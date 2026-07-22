from fastapi import APIRouter
from pydantic import BaseModel

from app.deps import AuthDep, DbDep

router = APIRouter(prefix="/collections", tags=["collections"])

_second_contact_sent: set[str] = set()


class ContactRequest(BaseModel):
    client_name: str
    contact_type: str  # "first" | "second"


@router.get("")
async def list_collections(current: AuthDep, db: DbDep):
    items = _demo_collections()
    for item in items:
        if item["cliente"] in _second_contact_sent:
            item["segundo_contato_enviado"] = True
    return {
        "acoes_automaticas": _demo_acoes(),
        "inadimplentes": items,
    }


@router.post("/contact")
async def send_contact(body: ContactRequest, current: AuthDep, db: DbDep):
    current.require_role("admin", "editor")
    if body.contact_type == "second":
        _second_contact_sent.add(body.client_name)
    return {"ok": True, "client": body.client_name, "contact_type": body.contact_type}


def _demo_acoes():
    return [
        {"acao": "1º contato enviado via WhatsApp", "cliente": "Tech Solutions ME", "hora": "09:15", "status": "lido"},
        {"acao": "Boleto renegociado gerado", "cliente": "Eventos & Cia LTDA", "hora": "09:18", "status": "entregue"},
        {"acao": "1º contato enviado via WhatsApp", "cliente": "Autoland ME", "hora": "09:22", "status": "lido"},
    ]


def _demo_collections():
    return [
        {"cliente": "Tech Solutions ME", "valor": "R$ 2.400,00", "dias": 15, "historico": "novo", "whats": "lido", "segundo_contato_enviado": False},
        {"cliente": "Eventos & Cia LTDA", "valor": "R$ 1.800,00", "dias": 47, "historico": "reincidente", "whats": "entregue", "segundo_contato_enviado": False},
        {"cliente": "Autoland ME", "valor": "R$ 980,00", "dias": 22, "historico": "novo", "whats": "lido", "segundo_contato_enviado": False},
        {"cliente": "Distribuidora Norte", "valor": "R$ 5.200,00", "dias": 62, "historico": "reincidente", "whats": "nao_lido", "segundo_contato_enviado": False},
    ]
