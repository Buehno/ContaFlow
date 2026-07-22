from typing import Annotated
import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db, set_tenant_context
from app.core.security import decode_token
from app.models.user import User, UserRole

bearer = HTTPBearer()


class CurrentUser:
    def __init__(self, user: User, tenant_id: uuid.UUID, role: str):
        self.user = user
        self.tenant_id = tenant_id
        self.role = role

    def require_role(self, *roles: str) -> None:
        if self.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Permissão insuficiente",
            )


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CurrentUser:
    token = credentials.credentials
    payload = decode_token(token)

    if not payload or payload.get("type") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido ou expirado",
        )

    user_id = payload.get("sub")
    tenant_id = payload.get("tenant_id")
    role = payload.get("role", UserRole.viewer)

    result = await db.execute(
        select(User).where(User.id == uuid.UUID(user_id), User.is_active == True)
    )
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuário não encontrado",
        )

    # Set RLS context for this request
    await set_tenant_context(db, tenant_id)

    return CurrentUser(user=user, tenant_id=uuid.UUID(tenant_id), role=role)


# Shorthand type aliases
AuthDep = Annotated[CurrentUser, Depends(get_current_user)]
DbDep = Annotated[AsyncSession, Depends(get_db)]


def require_admin(current: AuthDep) -> CurrentUser:
    current.require_role(UserRole.admin)
    return current


AdminDep = Annotated[CurrentUser, Depends(require_admin)]
