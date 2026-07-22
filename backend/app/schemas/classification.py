import uuid
from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel


class ClassificationOut(BaseModel):
    model_config = {"from_attributes": True}

    id: uuid.UUID
    transaction_id: uuid.UUID
    category: str
    subcategory: str | None
    confidence: Decimal
    method: str
    agent_reasoning: str | None
    is_approved: bool
    overridden_category: str | None
    final_category: str
    needs_review: bool
    created_at: datetime


class ClassificationReview(BaseModel):
    is_approved: bool
    overridden_category: str | None = None


class ClassificationBatchApprove(BaseModel):
    transaction_ids: list[uuid.UUID]


class ReviewQueueItem(BaseModel):
    classification: ClassificationOut
    transaction: "TransactionOut"  # type: ignore[name-defined]


class ReviewQueueOut(BaseModel):
    items: list[ReviewQueueItem]
    total: int
    auto_approved_pct: float
