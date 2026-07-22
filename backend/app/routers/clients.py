import uuid
from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.deps import AuthDep, DbDep
from app.models.client import Client
from app.schemas.client import ClientCreate, ClientUpdate, ClientOut, ClientOutWithToken

router = APIRouter(prefix="/clients", tags=["clients"])


@router.get("", response_model=list[ClientOut])
async def list_clients(current: AuthDep, db: DbDep, active_only: bool = True):
    q = select(Client).where(Client.tenant_id == current.tenant_id)
    if active_only:
        q = q.where(Client.is_active == True)
    q = q.order_by(Client.razao_social)
    result = await db.execute(q)
    return result.scalars().all()


@router.post("", response_model=ClientOutWithToken, status_code=status.HTTP_201_CREATED)
async def create_client(body: ClientCreate, current: AuthDep, db: DbDep):
    current.require_role("admin", "editor")

    # Check CNPJ uniqueness within tenant
    existing = await db.execute(
        select(Client).where(Client.tenant_id == current.tenant_id, Client.cnpj == body.cnpj)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status.HTTP_409_CONFLICT, "CNPJ já cadastrado neste escritório")

    client = Client(tenant_id=current.tenant_id, **body.model_dump())
    db.add(client)
    await db.commit()
    await db.refresh(client)
    return client


@router.get("/{client_id}", response_model=ClientOutWithToken)
async def get_client(client_id: uuid.UUID, current: AuthDep, db: DbDep):
    result = await db.execute(
        select(Client).where(Client.id == client_id, Client.tenant_id == current.tenant_id)
    )
    client = result.scalar_one_or_none()
    if not client:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cliente não encontrado")
    return client


@router.patch("/{client_id}", response_model=ClientOut)
async def update_client(client_id: uuid.UUID, body: ClientUpdate, current: AuthDep, db: DbDep):
    current.require_role("admin", "editor")
    result = await db.execute(
        select(Client).where(Client.id == client_id, Client.tenant_id == current.tenant_id)
    )
    client = result.scalar_one_or_none()
    if not client:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cliente não encontrado")

    for field, value in body.model_dump(exclude_none=True).items():
        setattr(client, field, value)

    await db.commit()
    await db.refresh(client)
    return client


@router.delete("/{client_id}", status_code=status.HTTP_204_NO_CONTENT)
async def deactivate_client(client_id: uuid.UUID, current: AuthDep, db: DbDep):
    current.require_role("admin")
    result = await db.execute(
        select(Client).where(Client.id == client_id, Client.tenant_id == current.tenant_id)
    )
    client = result.scalar_one_or_none()
    if not client:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cliente não encontrado")

    client.is_active = False
    await db.commit()
