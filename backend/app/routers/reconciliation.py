import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, status, Query
from sqlalchemy import select
from pydantic import BaseModel

from app.deps import AuthDep, DbDep
from app.models.reconciliation import ReconciliationResult

router = APIRouter(prefix="/reconciliation", tags=["reconciliation"])


class ResolveRequest(BaseModel):
    action: str  # "include_in_system" | "reverse"
    notes: str | None = None


@router.get("")
async def get_reconciliation(
    current: AuthDep,
    db: DbDep,
    cnpj_cliente: str | None = Query(None),
    month_ref: str = Query(default="2026-05"),
):
    q = select(ReconciliationResult).where(
        ReconciliationResult.tenant_id == current.tenant_id,
        ReconciliationResult.month_ref == month_ref,
    )
    if cnpj_cliente:
        q = q.where(ReconciliationResult.cnpj_cliente == cnpj_cliente)

    result = await db.execute(q)
    rows = result.scalars().all()

    if rows:
        row = rows[0]
        return {
            "id": str(row.id),
            "cnpj_cliente": row.cnpj_cliente,
            "month_ref": row.month_ref,
            "total_bank": row.total_bank,
            "total_system": row.total_system,
            "conciliated": row.conciliated,
            "divergences_count": row.divergences,
            "divergence_details": row.divergence_details or _demo_divergences(),
            "is_complete": row.is_complete,
        }

    # No real data yet — return demo
    return {
        "id": None,
        "cnpj_cliente": cnpj_cliente or "34567890000122",
        "month_ref": month_ref,
        "total_bank": 487,
        "total_system": 487,
        "conciliated": 485,
        "divergences_count": 2,
        "divergence_details": _demo_divergences(),
        "is_complete": False,
    }


@router.patch("/{reconciliation_id}/resolve", status_code=status.HTTP_200_OK)
async def resolve_divergence(
    reconciliation_id: uuid.UUID,
    body: ResolveRequest,
    current: AuthDep,
    db: DbDep,
):
    result = await db.execute(
        select(ReconciliationResult).where(
            ReconciliationResult.id == reconciliation_id,
            ReconciliationResult.tenant_id == current.tenant_id,
        )
    )
    rec = result.scalar_one_or_none()
    if not rec:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conciliação não encontrada")

    rec.divergences = max(0, rec.divergences - 1)
    rec.conciliated = rec.conciliated + 1
    if rec.divergences == 0:
        rec.is_complete = True
        rec.completed_at = datetime.now(timezone.utc)

    await db.commit()
    return {"ok": True, "divergences_remaining": rec.divergences}


def _demo_divergences():
    return [
        {
            "id": "div-001",
            "data": "10/05/2026",
            "descricao": "TED RECEBIDO CLIENTE ANTIGO QUITACAO",
            "valor": "R$ 8.200,00",
            "tipo": "falta_sistema",
            "sugestao": "Incluir como Receita de Serviços no sistema contábil",
        },
        {
            "id": "div-002",
            "data": "15/05/2026",
            "descricao": "NOTA FISCAL 4521 - MATERIAL ESCRITORIO",
            "valor": "R$ 340,00",
            "tipo": "falta_extrato",
            "sugestao": "Estornar lançamento ou aguardar débito bancário em até 3 dias úteis",
        },
    ]
