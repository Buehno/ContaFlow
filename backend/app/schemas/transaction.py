import uuid
from datetime import date, datetime
from decimal import Decimal
from pydantic import BaseModel


class TransactionOut(BaseModel):
    model_config = {"from_attributes": True}

    id: uuid.UUID
    cnpj_cliente: str
    date: date
    amount: Decimal
    description: str
    bank_id: str | None
    transaction_type: str | None
    source_type: str | None
    month_ref: str
    is_duplicate: bool
    created_at: datetime


class TransactionFilter(BaseModel):
    cnpj_cliente: str | None = None
    month_ref: str | None = None
    source_type: str | None = None
    skip: int = 0
    limit: int = 100
