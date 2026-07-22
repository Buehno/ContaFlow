"""
BaseAgent: shared infrastructure for all ContaFlow AI agents.

Every agent:
  - Logs every action to audit_trail with SHA-256 of the input
  - Tracks token usage and duration
  - Emits structured logs via structlog
  - Handles retries with exponential backoff
  - Reports to Redis on job completion
"""

import time
import uuid
import asyncio
from abc import ABC, abstractmethod
from typing import Any

import structlog
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditTrail

logger = structlog.get_logger()

MAX_RETRIES = 3
RETRY_BASE_DELAY = 2.0  # seconds


class AgentError(Exception):
    def __init__(self, agent: str, message: str, retryable: bool = True):
        super().__init__(message)
        self.agent = agent
        self.retryable = retryable


class BaseAgent(ABC):
    name: str = "base_agent"

    def __init__(self, db: AsyncSession):
        self.db = db
        self.log = logger.bind(agent=self.name)

    async def run(
        self,
        tenant_id: uuid.UUID,
        cnpj_cliente: str | None,
        input_data: dict[str, Any],
    ) -> dict[str, Any]:
        """Entry point. Wraps _execute with audit logging and retry logic."""
        start = time.perf_counter()
        input_hash = AuditTrail.hash_input(input_data)

        self.log.info("agent_start", tenant_id=str(tenant_id), cnpj=cnpj_cliente)

        last_error: Exception | None = None
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                result = await self._execute(tenant_id, cnpj_cliente, input_data)
                duration_ms = round((time.perf_counter() - start) * 1000)

                await self._log_audit(
                    tenant_id=tenant_id,
                    cnpj_cliente=cnpj_cliente,
                    action=result.get("action", "completed"),
                    input_hash=input_hash,
                    output_summary=result.get("summary"),
                    confidence=result.get("confidence"),
                    tokens_used=result.get("tokens_used"),
                    duration_ms=duration_ms,
                    metadata=result.get("metadata"),
                )

                self.log.info(
                    "agent_complete",
                    tenant_id=str(tenant_id),
                    duration_ms=duration_ms,
                    tokens=result.get("tokens_used"),
                )
                return result

            except AgentError as e:
                last_error = e
                if not e.retryable or attempt == MAX_RETRIES:
                    break
                delay = RETRY_BASE_DELAY ** attempt
                self.log.warning("agent_retry", attempt=attempt, delay=delay, error=str(e))
                await asyncio.sleep(delay)

            except Exception as e:
                last_error = e
                self.log.error("agent_error", error=str(e), attempt=attempt)
                if attempt == MAX_RETRIES:
                    break
                await asyncio.sleep(RETRY_BASE_DELAY ** attempt)

        duration_ms = round((time.perf_counter() - start) * 1000)
        await self._log_audit(
            tenant_id=tenant_id,
            cnpj_cliente=cnpj_cliente,
            action="failed",
            input_hash=input_hash,
            output_summary=str(last_error),
            duration_ms=duration_ms,
        )
        raise AgentError(self.name, str(last_error), retryable=False)

    @abstractmethod
    async def _execute(
        self,
        tenant_id: uuid.UUID,
        cnpj_cliente: str | None,
        input_data: dict[str, Any],
    ) -> dict[str, Any]:
        """Implement agent logic here."""

    async def _log_audit(
        self,
        tenant_id: uuid.UUID,
        cnpj_cliente: str | None,
        action: str,
        input_hash: str,
        output_summary: str | None = None,
        confidence: float | None = None,
        tokens_used: int | None = None,
        duration_ms: int | None = None,
        metadata: dict | None = None,
    ) -> None:
        entry = AuditTrail(
            tenant_id=tenant_id,
            cnpj_cliente=cnpj_cliente,
            agent_name=self.name,
            action=action,
            input_hash=input_hash,
            output_summary=output_summary,
            confidence=confidence,
            tokens_used=tokens_used,
            duration_ms=duration_ms,
            metadata=metadata,
        )
        self.db.add(entry)
        try:
            await self.db.commit()
        except Exception:
            await self.db.rollback()
