import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, status, Query
from sqlalchemy import select, func

from app.deps import AuthDep, DbDep
from app.models.classification import Classification
from app.models.transaction import Transaction
from app.schemas.classification import ClassificationOut, ClassificationReview, ClassificationBatchApprove

router = APIRouter(prefix="/classifications", tags=["classifications"])


@router.get("/review-queue", response_model=dict)
async def get_review_queue(
    current: AuthDep,
    db: DbDep,
    cnpj_cliente: str | None = Query(None),
    month_ref: str | None = Query(None),
):
    """Returns classifications that need human review (confidence < 90%)."""
    q = (
        select(Classification)
        .join(Transaction, Classification.transaction_id == Transaction.id)
        .where(
            Classification.tenant_id == current.tenant_id,
            Classification.is_approved == False,
        )
    )
    if cnpj_cliente:
        q = q.where(Transaction.cnpj_cliente == cnpj_cliente)
    if month_ref:
        q = q.where(Transaction.month_ref == month_ref)

    result = await db.execute(q.order_by(Classification.confidence.asc()))
    pending = result.scalars().all()

    # Count total for this month/client
    total_q = select(func.count(Classification.id)).where(
        Classification.tenant_id == current.tenant_id
    )
    total_result = await db.execute(total_q)
    total = total_result.scalar() or 1

    auto_pct = round((1 - len(pending) / total) * 100, 1) if total > 0 else 100.0

    return {
        "pending": [ClassificationOut.model_validate(c) for c in pending],
        "total_pending": len(pending),
        "auto_approved_pct": auto_pct,
    }


@router.patch("/{classification_id}/review", response_model=ClassificationOut)
async def review_classification(
    classification_id: uuid.UUID,
    body: ClassificationReview,
    current: AuthDep,
    db: DbDep,
):
    result = await db.execute(
        select(Classification).where(
            Classification.id == classification_id,
            Classification.tenant_id == current.tenant_id,
        )
    )
    clf = result.scalar_one_or_none()
    if not clf:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Classificação não encontrada")

    clf.is_approved = body.is_approved
    clf.reviewed_by = current.user.id
    clf.reviewed_at = datetime.now(timezone.utc)

    if body.overridden_category:
        clf.overridden_category = body.overridden_category

    await db.commit()
    await db.refresh(clf)
    return clf


@router.post("/batch-approve", status_code=status.HTTP_200_OK)
async def batch_approve(body: ClassificationBatchApprove, current: AuthDep, db: DbDep):
    """Approve all pending classifications in batch (trust agent)."""
    result = await db.execute(
        select(Classification).where(
            Classification.id.in_(body.transaction_ids),
            Classification.tenant_id == current.tenant_id,
        )
    )
    items = result.scalars().all()

    now = datetime.now(timezone.utc)
    for clf in items:
        clf.is_approved = True
        clf.reviewed_by = current.user.id
        clf.reviewed_at = now

    await db.commit()
    return {"approved": len(items)}
