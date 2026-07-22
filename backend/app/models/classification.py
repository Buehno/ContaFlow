import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import String, DateTime, Numeric, ForeignKey, Boolean, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ClassificationMethod(str):
    RULE = "rule"          # Fixed rule from RuleEngine (highest priority)
    HISTORY = "history"    # Matched from 12-month history
    SEMANTIC = "semantic"  # Claude API semantic analysis


class Classification(Base):
    """AI classification result for a bank transaction."""

    __tablename__ = "classifications"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    transaction_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("transactions.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    # Classification result
    category: Mapped[str] = mapped_column(String(200), nullable=False)
    subcategory: Mapped[str | None] = mapped_column(String(200))
    confidence: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    method: Mapped[str] = mapped_column(String(20), nullable=False)  # rule/history/semantic
    # Claude reasoning (only for semantic method)
    agent_reasoning: Mapped[str | None] = mapped_column(Text)
    # Human review
    is_approved: Mapped[bool] = mapped_column(Boolean, default=False)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Override: if human changed the category
    overridden_category: Mapped[str | None] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    transaction: Mapped["Transaction"] = relationship("Transaction", lazy="selectin")  # type: ignore[name-defined]

    @property
    def final_category(self) -> str:
        return self.overridden_category or self.category

    @property
    def needs_review(self) -> bool:
        return float(self.confidence) < 90.0 and self.method == ClassificationMethod.SEMANTIC
