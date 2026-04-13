import uuid
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.account import AccountCreate, AccountUpdate

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/accounts")
async def list_accounts(user: dict = Depends(get_current_user)):
    db = get_db()
    accounts = await db.accounts.find(
        {"user_id": user["user_id"]}, {"_id": 0}
    ).sort("created_at", 1).to_list(100)
    for acc in accounts:
        acc["tx_count"] = await db.transactions.count_documents(
            {"user_id": user["user_id"], "account_id": acc["account_id"]}
        )
    return {"accounts": accounts}


@router.post("/accounts")
async def create_account(body: AccountCreate, user: dict = Depends(get_current_user)):
    db = get_db()
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "account_id": f"acc_{uuid.uuid4().hex[:12]}",
        "user_id": user["user_id"],
        **body.dict(),
        "last_updated": now,
        "created_at": now,
    }
    await db.accounts.insert_one(doc)
    doc.pop("_id", None)
    doc["tx_count"] = 0
    return doc


@router.patch("/accounts/{account_id}")
async def update_account(account_id: str, body: AccountUpdate, user: dict = Depends(get_current_user)):
    db = get_db()
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    updates["last_updated"] = datetime.now(timezone.utc).isoformat()
    result = await db.accounts.update_one(
        {"account_id": account_id, "user_id": user["user_id"]}, {
            "$set": updates}
    )
    if result.matched_count == 0:
        raise HTTPException(404, "Account not found")
    doc = await db.accounts.find_one({"account_id": account_id}, {"_id": 0})
    return doc


@router.delete("/accounts/{account_id}")
async def delete_account(account_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    result = await db.accounts.delete_one(
        {"account_id": account_id, "user_id": user["user_id"]}
    )
    if result.deleted_count == 0:
        raise HTTPException(404, "Account not found")
    return {"success": True}
