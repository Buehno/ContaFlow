import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import String, DateTime, Date, Numeric, ForeignKey, Text, Index
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Transaction(Base):
    """Raw bank transaction imported from OFX, PDF or Open Banking."""

    __tablename__ = "transactions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    cnpj_cliente: Mapped[str] = mapped_column(String(14), nullable=False)
    date: Mapped[date] = mapped_column(Date, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(15, 2), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    # OFX fields
    bank_id: Mapped[str | None] = mapped_column(String(20))
    account_id: Mapped[str | None] = mapped_column(String(50))
    fit_id: Mapped[str | None] = mapped_column(String(100))  # OFX unique ID
    transaction_type: Mapped[str | None] = mapped_column(String(10))  # DEBIT/CREDIT
    # Source metadata
    source_file: Mapped[str | None] = mapped_column(String(500))
    source_type: Mapped[str | None] = mapped_column(String(20))  # ofx/pdf/open_banking
    raw_data: Mapped[dict | None] = mapped_column(JSONB)
    # Month reference for partitioning
    month_ref: Mapped[str] = mapped_column(String(7), nullable=False)  # YYYY-MM
    is_duplicate: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (
        Index("idx_transactions_tenant_cnpj_date", "tenant_id", "cnpj_cliente", "date"),
        Index("idx_transactions_month_ref", "tenant_id", "month_ref"),
    )
