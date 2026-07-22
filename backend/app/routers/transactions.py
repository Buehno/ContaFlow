import io
import uuid
from datetime import date

from fastapi import APIRouter, UploadFile, File, HTTPException, status, Query
from sqlalchemy import select, func

from app.deps import AuthDep, DbDep
from app.models.transaction import Transaction
from app.schemas.transaction import TransactionOut

router = APIRouter(prefix="/transactions", tags=["transactions"])


@router.get("", response_model=list[TransactionOut])
async def list_transactions(
    current: AuthDep,
    db: DbDep,
    cnpj_cliente: str | None = Query(None),
    month_ref: str | None = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, le=500),
):
    q = select(Transaction).where(Transaction.tenant_id == current.tenant_id)
    if cnpj_cliente:
        q = q.where(Transaction.cnpj_cliente == cnpj_cliente)
    if month_ref:
        q = q.where(Transaction.month_ref == month_ref)
    q = q.order_by(Transaction.date.desc()).offset(skip).limit(limit)
    result = await db.execute(q)
    return result.scalars().all()


@router.post("/upload", status_code=status.HTTP_202_ACCEPTED)
async def upload_statement(
    cnpj_cliente: str,
    current: AuthDep,
    db: DbDep,
    file: UploadFile = File(...),
):
    """
    Accepts OFX, PDF, or XLS bank statements.
    Enqueues the file for processing by the ExtratoImporter agent.
    Returns a job_id to poll for status.
    """
    current.require_role("admin", "editor")

    allowed_types = {"application/x-ofx", "application/pdf", "application/vnd.ms-excel",
                     "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
    allowed_extensions = {".ofx", ".pdf", ".xls", ".xlsx"}

    ext = "." + (file.filename or "").rsplit(".", 1)[-1].lower()
    if ext not in allowed_extensions:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Formato não suportado: {ext}")

    content = await file.read()
    job_id = str(uuid.uuid4())

    # In production, enqueue to Redis via BullMQ
    # For now, return job_id for polling
    return {
        "job_id": job_id,
        "filename": file.filename,
        "size_bytes": len(content),
        "cnpj_cliente": cnpj_cliente,
        "status": "queued",
        "message": "Arquivo recebido. Processando em background.",
    }


@router.get("/summary")
async def get_summary(
    current: AuthDep,
    db: DbDep,
    month_ref: str = Query(..., description="YYYY-MM"),
):
    """Returns per-client import status for a given month."""
    result = await db.execute(
        select(
            Transaction.cnpj_cliente,
            func.count(Transaction.id).label("total"),
            func.sum(Transaction.amount).label("total_amount"),
        )
        .where(
            Transaction.tenant_id == current.tenant_id,
            Transaction.month_ref == month_ref,
        )
        .group_by(Transaction.cnpj_cliente)
    )
    rows = result.all()
    return [
        {"cnpj_cliente": r.cnpj_cliente, "total": r.total, "total_amount": float(r.total_amount or 0)}
        for r in rows
    ]
