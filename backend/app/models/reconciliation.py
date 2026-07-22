import uuid
from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum

from sqlalchemy import String, DateTime, Numeric, ForeignKey, Text, Index
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class DivergenceType(str, Enum):
    MISSING_IN_SYSTEM = "MISSING_IN_SYSTEM"  # exists in bank, not in accounting
    MISSING_IN_BANK = "MISSING_IN_BANK"      # exists in accounting, not in bank
    VALUE_MISMATCH = "VALUE_MISMATCH"         # same transaction, different value
    DATE_MISMATCH = "DATE_MISMATCH"


class ReconciliationResult(Base):
    """Stores bank reconciliation results per client per month."""

    __tablename__ = "reconciliation_results"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    cnpj_cliente: Mapped[str] = mapped_column(String(14), nullable=False)
    month_ref: Mapped[str] = mapped_column(String(7), nullable=False)  # YYYY-MM
    # Summary
    total_bank: Mapped[int] = mapped_column(default=0)
    total_system: Mapped[int] = mapped_column(default=0)
    conciliated: Mapped[int] = mapped_column(default=0)
    divergences: Mapped[int] = mapped_column(default=0)
    # Divergence details (list of divergence objects)
    divergence_details: Mapped[list | None] = mapped_column(JSONB)
    # Agent suggestion for each divergence
    agent_suggestions: Mapped[dict | None] = mapped_column(JSONB)
    is_complete: Mapped[bool] = mapped_column(default=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (
        Index("idx_reconciliation_tenant_cnpj_month", "tenant_id", "cnpj_cliente", "month_ref"),
    )
