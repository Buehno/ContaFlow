from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.deps import AuthDep, DbDep

router = APIRouter(prefix="/reports", tags=["reports"])

# In-memory store for demo (replaced by DB in production)
_approved: set[int] = set()


class ApproveRequest(BaseModel):
    report_id: int


@router.get("")
async def list_reports(
    current: AuthDep,
    db: DbDep,
    month_ref: str = Query(default="2026-05"),
):
    reports = _demo_reports()
    for r in reports:
        if r["id"] in _approved:
            r["status"] = "aprovado"
    return {"reports": reports, "month_ref": month_ref}


@router.post("/{report_id}/approve")
async def approve_report(report_id: int, current: AuthDep, db: DbDep):
    current.require_role("admin", "editor")
    _approved.add(report_id)
    return {"ok": True, "report_id": report_id}


def _demo_reports():
    return [
        {
            "id": 1,
            "cliente": "Auto Peças Souza",
            "mes": "Maio 2026",
            "status": "pendente",
            "motivo": "Variação de despesas > 30% — requer revisão manual",
            "leitura": "nao_lido",
            "varFat": -8,
            "posVar": False,
        },
        {
            "id": 2,
            "cliente": "Tech Solutions ME",
            "mes": "Maio 2026",
            "status": "pendente",
            "motivo": "Receita atípica identificada no balancete",
            "leitura": "nao_lido",
            "varFat": 34,
            "posVar": True,
        },
        {
            "id": 3,
            "cliente": "Mercearia do João LTDA",
            "mes": "Maio 2026",
            "status": "aprovado",
            "motivo": None,
            "leitura": "lido",
            "varFat": 23,
            "posVar": True,
        },
        {
            "id": 4,
            "cliente": "Padaria Bom Sabor ME",
            "mes": "Maio 2026",
            "status": "aprovado",
            "motivo": None,
            "leitura": "entregue",
            "varFat": -3,
            "posVar": False,
        },
        {
            "id": 5,
            "cliente": "Eventos & Cia LTDA",
            "mes": "Maio 2026",
            "status": "aprovado",
            "motivo": None,
            "leitura": "lido",
            "varFat": 11,
            "posVar": True,
        },
    ]
