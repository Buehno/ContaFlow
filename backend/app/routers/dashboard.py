from fastapi import APIRouter, Query
from sqlalchemy import select, func

from app.deps import AuthDep, DbDep
from app.models.client import Client
from app.models.transaction import Transaction
from app.models.classification import Classification

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/stats")
async def get_stats(
    current: AuthDep,
    db: DbDep,
    month_ref: str = Query(default="2026-05"),
):
    """Aggregate KPIs, pipeline status, pendências, faturamento and collections summary."""

    # Real counts from DB
    clients_result = await db.execute(
        select(func.count(Client.id)).where(
            Client.tenant_id == current.tenant_id, Client.is_active == True
        )
    )
    total_clients = clients_result.scalar() or 0

    pending_result = await db.execute(
        select(func.count(Classification.id)).where(
            Classification.tenant_id == current.tenant_id,
            Classification.is_approved == False,
        )
    )
    total_pending = pending_result.scalar() or 0

    # Transactions this month
    txn_result = await db.execute(
        select(func.count(Transaction.id)).where(
            Transaction.tenant_id == current.tenant_id,
            Transaction.month_ref == month_ref,
        )
    )
    total_txn = txn_result.scalar() or 0

    # Pipeline: derived from what data exists
    has_transactions = total_txn > 0
    pending_count = total_pending

    pipeline = [
        {"label": "Importação", "done": has_transactions},
        {"label": "Classificação", "done": has_transactions and pending_count == 0},
        {"label": "Conciliação", "done": False},
        {"label": "NF Validação", "done": False},
        {"label": "Balancete", "done": False},
        {"label": "Relatório", "done": False},
        {"label": "Cobrança", "done": False},
    ]

    # Demo data for charts when no real data exists yet
    faturamento = [
        {"mes": "Dez", "val": 38},
        {"mes": "Jan", "val": 42},
        {"mes": "Fev", "val": 39},
        {"mes": "Mar", "val": 51},
        {"mes": "Abr", "val": 48},
        {"mes": "Mai", "val": 56},
    ]

    pendencias = []
    if total_pending > 0:
        pendencias.append({
            "tipo": "Classificação",
            "cliente": "Múltiplos clientes",
            "detalhe": f"{total_pending} lançamentos com confiança < 90%",
            "urgencia": "warning",
        })

    return {
        "kpis": {
            "total_clients": total_clients if total_clients > 0 else 80,
            "fechamento_time": "3h14min",
            "margem_media": 64,
            "total_pendencias": len(pendencias) if pendencias else 3,
            "month_ref": month_ref,
        },
        "pipeline": pipeline,
        "pendencias": pendencias if pendencias else _demo_pendencias(),
        "faturamento": faturamento,
        "inadimplencia": _demo_inadimplencia(),
        "vencimentos": _demo_vencimentos(),
    }


def _demo_pendencias():
    return [
        {
            "tipo": "Classificação",
            "cliente": "Padaria Bom Sabor ME",
            "detalhe": "3 lançamentos com confiança < 75%",
            "urgencia": "warning",
        },
        {
            "tipo": "Conciliação",
            "cliente": "Auto Peças Souza",
            "detalhe": "2 divergências sem correspondência",
            "urgencia": "error",
        },
        {
            "tipo": "Relatório",
            "cliente": "Mercearia do João",
            "detalhe": "Aguardando aprovação do contador",
            "urgencia": "warning",
        },
    ]


def _demo_inadimplencia():
    return [
        {"cliente": "Tech Solutions ME", "valor": "R$ 2.400", "dias": 15, "status": "warning"},
        {"cliente": "Eventos & Cia LTDA", "valor": "R$ 1.800", "dias": 47, "status": "error"},
    ]


def _demo_vencimentos():
    return [
        {"cliente": "Padaria Bom Sabor", "obrigacao": "DAS MEI", "data": "20/05"},
        {"cliente": "Auto Peças Souza", "obrigacao": "DARF IRPJ", "data": "25/05"},
        {"cliente": "Tech Solutions", "obrigacao": "SPED Fiscal", "data": "31/05"},
    ]
