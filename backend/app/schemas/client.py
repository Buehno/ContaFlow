import uuid
from datetime import datetime
from pydantic import BaseModel, EmailStr, field_validator
import re


class ClientCreate(BaseModel):
    cnpj: str
    razao_social: str
    nome_fantasia: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    regime_tributario: str | None = None
    banco_principal: str | None = None
    observacoes: str | None = None

    @field_validator("cnpj")
    @classmethod
    def validate_cnpj(cls, v: str) -> str:
        digits = re.sub(r"\D", "", v)
        if len(digits) != 14:
            raise ValueError("CNPJ deve ter 14 dígitos")
        return digits


class ClientUpdate(BaseModel):
    razao_social: str | None = None
    nome_fantasia: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    regime_tributario: str | None = None
    banco_principal: str | None = None
    observacoes: str | None = None
    is_active: bool | None = None


class ClientOut(BaseModel):
    model_config = {"from_attributes": True}

    id: uuid.UUID
    tenant_id: uuid.UUID
    cnpj: str
    razao_social: str
    nome_fantasia: str | None
    email: str | None
    phone: str | None
    regime_tributario: str | None
    banco_principal: str | None
    open_banking_enabled: bool
    is_active: bool
    created_at: datetime


class ClientOutWithToken(ClientOut):
    portal_token: str
