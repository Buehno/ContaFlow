"""
Redis job queue. Each tenant has isolated queues to prevent one large
client from blocking others (as specified in the architecture doc).

Job schema:
  {
    "job_id": "uuid",
    "tenant_id": "uuid",
    "cnpj_cliente": "12345678000100",
    "agent": "extrato_importer" | "lancamento_classifier" | ...,
    "payload": { ... agent-specific data ... },
    "attempts": 0,
    "created_at": "ISO-8601"
  }
"""

import json
import uuid
from datetime import datetime, timezone
from typing import Any

import redis.asyncio as aioredis

from app.config import settings

_pool: aioredis.Redis | None = None


def get_redis() -> aioredis.Redis:
    global _pool
    if _pool is None:
        _pool = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
    return _pool


def _queue_key(tenant_id: str, agent: str) -> str:
    return f"cf:queue:{tenant_id}:{agent}"


def _job_key(job_id: str) -> str:
    return f"cf:job:{job_id}"


async def enqueue(
    tenant_id: str,
    agent: str,
    payload: dict[str, Any],
    cnpj_cliente: str | None = None,
) -> str:
    r = get_redis()
    job_id = str(uuid.uuid4())
    job = {
        "job_id": job_id,
        "tenant_id": tenant_id,
        "cnpj_cliente": cnpj_cliente,
        "agent": agent,
        "payload": payload,
        "attempts": 0,
        "status": "queued",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    serialized = json.dumps(job)

    pipe = r.pipeline()
    # Per-tenant queue (for future direct polling)
    await pipe.lpush(_queue_key(tenant_id, agent), job_id)
    # Job metadata (TTL: 24h)
    await pipe.setex(_job_key(job_id), 86400, serialized)
    # Global dispatch queue — worker BRPOPs from here
    await pipe.lpush("cf:dispatch", job_id)
    await pipe.execute()

    return job_id


async def get_job_status(job_id: str) -> dict | None:
    r = get_redis()
    raw = await r.get(_job_key(job_id))
    return json.loads(raw) if raw else None


async def update_job_status(
    job_id: str,
    status: str,
    result: dict | None = None,
    error: str | None = None,
) -> None:
    r = get_redis()
    raw = await r.get(_job_key(job_id))
    if not raw:
        return
    job = json.loads(raw)
    job["status"] = status
    job["updated_at"] = datetime.now(timezone.utc).isoformat()
    if result:
        job["result"] = result
    if error:
        job["error"] = error
    await r.setex(_job_key(job_id), 86400, json.dumps(job))


async def dequeue(tenant_id: str, agent: str, timeout: int = 5) -> dict | None:
    """Blocking pop. Returns the full job dict or None if timeout."""
    r = get_redis()
    result = await r.brpop(_queue_key(tenant_id, agent), timeout=timeout)
    if not result:
        return None
    _, job_id = result
    raw = await r.get(_job_key(job_id))
    return json.loads(raw) if raw else None
