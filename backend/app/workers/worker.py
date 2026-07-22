"""
Background worker — pulls jobs from per-tenant Redis queues and dispatches
them to the correct agent. One worker process handles all tenants via
asyncio concurrency; deploy multiple replicas for higher throughput.

Agent registry maps the "agent" field in the job envelope to the class
that handles it. Adding a new agent only requires:
  1. Implementing a BaseAgent subclass
  2. Registering it in AGENT_REGISTRY below

Worker lifecycle:
  - Polls every tenant's queues in round-robin order
  - On job pickup: updates status → "processing"
  - On success:    updates status → "completed" with result payload
  - On AgentError retryable=True:  increments attempts, re-queues (max 3)
  - On AgentError retryable=False: updates status → "failed" (no retry)
  - On unexpected exception: logs full traceback, marks "failed"
"""

import asyncio
import signal
import uuid
from typing import Any

import structlog
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal, set_tenant_context
from app.agents.base_agent import AgentError
from app.agents.extrato_importer import ExtratoImporter
from app.agents.lancamento_classifier import LancamentoClassifier
from app.services import queue_service

logger = structlog.get_logger()

# ─── Agent Registry ──────────────────────────────────────────────────────────

AGENT_REGISTRY: dict[str, type] = {
    "extrato_importer": ExtratoImporter,
    "lancamento_classifier": LancamentoClassifier,
}

KNOWN_AGENTS = list(AGENT_REGISTRY.keys())

MAX_ATTEMPTS = 3
POLL_TIMEOUT = 5        # BRPOP timeout in seconds
CONCURRENCY  = 4        # max simultaneous jobs per worker process


class Worker:
    """
    Async worker that consumes jobs from Redis and runs agents.
    Each job is executed inside its own DB session and tenant context.
    """

    def __init__(self) -> None:
        self._semaphore = asyncio.Semaphore(CONCURRENCY)
        self._running = True

    def stop(self) -> None:
        self._running = False

    async def run(self) -> None:
        logger.info("worker_started", agents=KNOWN_AGENTS, concurrency=CONCURRENCY)

        tasks: set[asyncio.Task] = set()

        while self._running:
            # Fan out: try all known agents for all known tenants.
            # In practice, the queue key encodes the tenant, so we rely on
            # a "global" sentinel approach — one queue per (tenant, agent).
            # Since we don't keep a tenant registry in the worker, we use
            # the broadcast pattern: poll a shared "dispatch" queue that
            # contains (tenant_id, agent) hints, then pop from the specific
            # per-tenant queue.
            job = await self._poll_any()

            if job is None:
                await asyncio.sleep(0.1)
                continue

            await self._semaphore.acquire()
            task = asyncio.create_task(self._handle(job))
            tasks.add(task)
            task.add_done_callback(lambda t: (tasks.discard(t), self._semaphore.release()))

        # Drain in-flight tasks
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        logger.info("worker_stopped")

    async def _poll_any(self) -> dict | None:
        """
        Poll from a shared dispatch queue that the API enqueues job hints into.
        Each hint is just the job_id; the full job is fetched from Redis hash.
        Uses BRPOP with a short timeout to stay responsive to stop signals.
        """
        r = queue_service.get_redis()
        result = await r.brpop("cf:dispatch", timeout=POLL_TIMEOUT)
        if not result:
            return None
        _, job_id = result
        return await queue_service.get_job_status(job_id)

    async def _handle(self, job: dict) -> None:
        job_id     = job["job_id"]
        tenant_id  = uuid.UUID(job["tenant_id"])
        agent_name = job["agent"]
        payload    = job["payload"]
        cnpj       = job.get("cnpj_cliente")
        attempts   = job.get("attempts", 0) + 1

        log = logger.bind(job_id=job_id, agent=agent_name, tenant_id=str(tenant_id), attempt=attempts)
        log.info("job_started")

        await queue_service.update_job_status(job_id, "processing")

        agent_cls = AGENT_REGISTRY.get(agent_name)
        if agent_cls is None:
            await queue_service.update_job_status(
                job_id, "failed", error=f"Unknown agent: {agent_name}"
            )
            log.error("unknown_agent")
            return

        try:
            async with AsyncSessionLocal() as db:
                await set_tenant_context(db, tenant_id)
                agent = agent_cls(db=db)
                result = await agent.run(
                    tenant_id=tenant_id,
                    cnpj_cliente=cnpj,
                    input_data=payload,
                )

            await queue_service.update_job_status(job_id, "completed", result=result)
            log.info("job_completed", action=result.get("action"))

        except AgentError as exc:
            log.warning("agent_error", error=str(exc), retryable=exc.retryable)
            if exc.retryable and attempts < MAX_ATTEMPTS:
                await self._requeue(job, attempts)
            else:
                await queue_service.update_job_status(
                    job_id, "failed", error=str(exc)
                )

        except Exception as exc:
            log.exception("job_unexpected_error", error=str(exc))
            await queue_service.update_job_status(
                job_id, "failed", error=f"Internal error: {exc}"
            )

    @staticmethod
    async def _requeue(job: dict, attempts: int) -> None:
        """Re-push job to the dispatch queue with incremented attempt counter."""
        r = queue_service.get_redis()
        job["attempts"] = attempts
        job["status"]   = "queued"

        import json
        from datetime import datetime, timezone
        job["updated_at"] = datetime.now(timezone.utc).isoformat()

        job_id = job["job_id"]
        await r.setex(queue_service._job_key(job_id), 86400, json.dumps(job))
        # Re-push hint to dispatch queue (LPUSH = back of priority)
        await r.lpush("cf:dispatch", job_id)
        logger.info("job_requeued", job_id=job_id, attempts=attempts)


# ─── Entrypoint ──────────────────────────────────────────────────────────────

async def main() -> None:
    worker = Worker()

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, worker.stop)

    await worker.run()


if __name__ == "__main__":
    asyncio.run(main())
