from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.core.middleware import RequestLoggingMiddleware
from app.database import engine, Base
from app.routers import auth, clients, transactions, classifications, dashboard, reconciliation, reports, collections, portal

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("contaflow_api_starting", env=settings.APP_ENV)
    # In development, auto-create tables
    if not settings.is_production:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()
    logger.info("contaflow_api_stopped")


app = FastAPI(
    title="ContaFlow API",
    version="1.0.0",
    description="Plataforma SaaS de Automação Contábil com IA — IAgentics",
    lifespan=lifespan,
    docs_url="/docs" if not settings.is_production else None,
    redoc_url="/redoc" if not settings.is_production else None,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(RequestLoggingMiddleware)

# Routers
app.include_router(auth.router, prefix="/api/v1")
app.include_router(clients.router, prefix="/api/v1")
app.include_router(transactions.router, prefix="/api/v1")
app.include_router(classifications.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(reconciliation.router, prefix="/api/v1")
app.include_router(reports.router, prefix="/api/v1")
app.include_router(collections.router, prefix="/api/v1")
app.include_router(portal.router, prefix="/api/v1")


@app.get("/health")
async def health():
    return {"status": "ok", "version": "1.0.0"}
