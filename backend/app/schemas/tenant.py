import uuid
from datetime import datetime
from pydantic import BaseModel, EmailStr


class TenantOut(BaseModel):
    model_config = {"from_attributes": True}

    id: uuid.UUID
    name: str
    cnpj: str
    email: str
    plan: str
    is_active: bool
    created_at: datetime


class TenantUpdate(BaseModel):
    name: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
