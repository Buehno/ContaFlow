import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.database import create_tenant_schema
from app.deps import DbDep, AuthDep
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse, RefreshRequest, RegisterRequest
from app.core.security import (
    verify_password,
    hash_password,
    create_access_token,
    create_refresh_token,
    decode_token,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest, db: DbDep):
    """Onboarding: creates tenant + first admin user + dedicated schema."""
    # Check if CNPJ/email already exists
    existing = await db.execute(select(Tenant).where(Tenant.cnpj == body.escritorio_cnpj))
    if existing.scalar_one_or_none():
        raise HTTPException(status.HTTP_409_CONFLICT, "CNPJ já cadastrado")

    existing_email = await db.execute(select(User).where(User.email == body.email))
    if existing_email.scalar_one_or_none():
        raise HTTPException(status.HTTP_409_CONFLICT, "E-mail já cadastrado")

    tenant_id = uuid.uuid4()
    schema_name = f"tenant_{str(tenant_id).replace('-', '_')}"

    tenant = Tenant(
        id=tenant_id,
        name=body.escritorio_name,
        cnpj=body.escritorio_cnpj,
        email=body.email,
        schema_name=schema_name,
    )
    db.add(tenant)

    user = User(
        tenant_id=tenant_id,
        email=body.email,
        hashed_password=hash_password(body.password),
        full_name=body.full_name,
        role="admin",
    )
    db.add(user)
    await db.commit()

    # Create isolated schema for this tenant
    await create_tenant_schema(str(tenant_id))

    access = create_access_token(str(user.id), str(tenant_id), user.role)
    refresh = create_refresh_token(str(user.id))

    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=900,  # 15 min
    )


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, db: DbDep):
    result = await db.execute(select(User).where(User.email == body.email, User.is_active == True))
    user = result.scalar_one_or_none()

    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Credenciais inválidas")

    # Update last login
    user.last_login_at = datetime.now(timezone.utc)
    await db.commit()

    access = create_access_token(str(user.id), str(user.tenant_id), user.role)
    refresh = create_refresh_token(str(user.id))

    return TokenResponse(access_token=access, refresh_token=refresh, expires_in=900)


@router.post("/refresh", response_model=TokenResponse)
async def refresh(body: RefreshRequest, db: DbDep):
    payload = decode_token(body.refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Refresh token inválido")

    result = await db.execute(
        select(User).where(User.id == uuid.UUID(payload["sub"]), User.is_active == True)
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Usuário não encontrado")

    access = create_access_token(str(user.id), str(user.tenant_id), user.role)
    new_refresh = create_refresh_token(str(user.id))

    return TokenResponse(access_token=access, refresh_token=new_refresh, expires_in=900)


@router.get("/me")
async def me(current: AuthDep):
    return {
        "id": str(current.user.id),
        "email": current.user.email,
        "full_name": current.user.full_name,
        "role": current.role,
        "tenant_id": str(current.tenant_id),
    }
