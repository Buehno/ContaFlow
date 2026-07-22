from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.database import AsyncSessionLocal
from app.models.client import Client

router = APIRouter(prefix="/portal", tags=["portal"])


@router.get("/{token}")
async def get_portal_data(token: str):
    """Public endpoint — accessed via portal_token sent to the PME client."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Client).where(Client.portal_token == token, Client.is_active == True)
        )
        client = result.scalar_one_or_none()

    if not client:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Portal não encontrado")

    # Real financial data would come from transactions/classifications
    # For now, return demo data scoped to this client
    return {
        "empresa": client.razao_social,
        "cnpj": client.cnpj,
        "mes": "Maio 2026",
        "faturamento": 128000,
        "despesas": 89600,
        "resultado": 38400,
        "varFat": 23,
        "varDesp": 8,
        "varRes": 41,
        "impostos": [
            {"nome": "DAS MEI", "valor": "R$ 74,40", "venc": "20/05", "status": "pago"},
            {"nome": "DARF IRPJ", "valor": "R$ 890,00", "venc": "25/05", "status": "pendente"},
            {"nome": "ISS Municipal", "valor": "R$ 320,00", "venc": "10/05", "status": "pago"},
        ],
        "historico": [
            {"mes": "Dez", "val": 82},
            {"mes": "Jan", "val": 95},
            {"mes": "Fev", "val": 88},
            {"mes": "Mar", "val": 112},
            {"mes": "Abr", "val": 104},
            {"mes": "Mai", "val": 128},
        ],
    }
