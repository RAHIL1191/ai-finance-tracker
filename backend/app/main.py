import asyncio
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import init_db
from app.routers import (
    auth, transactions, accounts, budgets,
    bills, goals, networth, analytics,
    ai_assistant, email_ingestion, imports,
    portfolio, user,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="FinSight API", version="2.0.0",
              docs_url="/docs", redoc_url=None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router,             prefix="/api", tags=["Auth"])
app.include_router(transactions.router,
                   prefix="/api", tags=["Transactions"])
app.include_router(accounts.router,         prefix="/api", tags=["Accounts"])
app.include_router(budgets.router,          prefix="/api", tags=["Budgets"])
app.include_router(bills.router,            prefix="/api", tags=["Bills"])
app.include_router(goals.router,            prefix="/api", tags=["Goals"])
app.include_router(networth.router,         prefix="/api", tags=["Net Worth"])
app.include_router(analytics.router,        prefix="/api", tags=["Analytics"])
app.include_router(ai_assistant.router,     prefix="/api", tags=["AI"])
app.include_router(email_ingestion.router,  prefix="/api", tags=["Email"])
app.include_router(imports.router,          prefix="/api", tags=["Imports"])
app.include_router(portfolio.router,        prefix="/api", tags=["Portfolio"])
app.include_router(user.router,             prefix="/api", tags=["User"])


@app.on_event("startup")
async def startup():
    await init_db()
    from app.services.digest import weekly_digest_scheduler
    from app.services.email_poller import email_poller_scheduler
    asyncio.create_task(weekly_digest_scheduler())
    asyncio.create_task(email_poller_scheduler())
    logger.info("FinSight API v2 started ✓")


@app.get("/")
async def root():
    return {"status": "ok", "version": "2.0.0"}


@app.get("/api/health")
async def health():
    return {"status": "ok"}
