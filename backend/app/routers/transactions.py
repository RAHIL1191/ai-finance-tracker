import uuid
import logging
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.transaction import TransactionCreate, TransactionUpdate
from app.services.ai_helper import ai_categorize

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/transactions")
async def list_transactions(
    page: int = Query(1, ge=1),
    limit: int = Query(25, le=100),
    status: Optional[str] = None,
    type: Optional[str] = None,
    category: Optional[str] = None,
    search: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    account_id: Optional[str] = None,
    user: dict = Depends(get_current_user),
):
    db = get_db()
    query = {"user_id": user["user_id"]}
    if status:
        query["status"] = status
    if type:
        query["type"] = type
    if category:
        query["category"] = category
    if account_id:
        query["account_id"] = account_id
    if search:
        query["$or"] = [
            {"description": {"$regex": search, "$options": "i"}},
            {"merchant": {"$regex": search, "$options": "i"}},
        ]
    if start_date or end_date:
        date_q = {}
        if start_date:
            date_q["$gte"] = start_date
        if end_date:
            date_q["$lte"] = end_date + "T23:59:59"
        query["date"] = date_q

    total = await db.transactions.count_documents(query)
    skip = (page - 1) * limit
    docs = await db.transactions.find(query, {"_id": 0}).sort("date", -1).skip(skip).limit(limit).to_list(limit)
    return {"transactions": docs, "total": total, "page": page, "pages": (total + limit - 1) // limit}


@router.post("/transactions")
async def create_transaction(body: TransactionCreate, user: dict = Depends(get_current_user)):
    db = get_db()
    tx_id = f"tx_{uuid.uuid4().hex[:12]}"
    category = body.category
    subcategory = body.subcategory or ""

    if not category:
        result = await ai_categorize(body.description, body.amount)
        category = result.get("category", "Other")
        subcategory = result.get("subcategory", "")

    doc = {
        "transaction_id": tx_id,
        "user_id": user["user_id"],
        "amount": body.amount,
        "type": body.type,
        "category": category,
        "subcategory": subcategory,
        "description": body.description,
        "merchant": body.merchant or body.description,
        "date": body.date or datetime.now(timezone.utc).isoformat(),
        "notes": body.notes or "",
        "tags": body.tags,
        "account_id": body.account_id or "",
        "status": "confirmed",
        "source": "manual",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.transactions.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.patch("/transactions/{tx_id}")
async def update_transaction(tx_id: str, body: TransactionUpdate, user: dict = Depends(get_current_user)):
    db = get_db()
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    result = await db.transactions.update_one(
        {"transaction_id": tx_id, "user_id": user["user_id"]}, {
            "$set": updates}
    )
    if result.matched_count == 0:
        raise HTTPException(404, "Transaction not found")
    doc = await db.transactions.find_one({"transaction_id": tx_id}, {"_id": 0})
    return doc


@router.delete("/transactions/{tx_id}")
async def delete_transaction(tx_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    result = await db.transactions.delete_one(
        {"transaction_id": tx_id, "user_id": user["user_id"]}
    )
    if result.deleted_count == 0:
        raise HTTPException(404, "Transaction not found")
    return {"success": True}


@router.post("/transactions/{tx_id}/approve")
async def approve_transaction(tx_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    result = await db.transactions.update_one(
        {"transaction_id": tx_id, "user_id": user["user_id"]},
        {"$set": {"status": "confirmed",
                  "reviewed_at": datetime.now(timezone.utc).isoformat()}},
    )
    if result.matched_count == 0:
        raise HTTPException(404, "Transaction not found")
    return {"success": True}


@router.post("/transactions/{tx_id}/reject")
async def reject_transaction(tx_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    result = await db.transactions.update_one(
        {"transaction_id": tx_id, "user_id": user["user_id"]},
        {"$set": {"status": "rejected", "reviewed_at": datetime.now(
            timezone.utc).isoformat()}},
    )
    if result.matched_count == 0:
        raise HTTPException(404, "Transaction not found")
    return {"success": True}


@router.get("/transactions/pending")
async def pending_review(user: dict = Depends(get_current_user)):
    db = get_db()
    docs = await db.transactions.find(
        {"user_id": user["user_id"], "status": "pending_review"},
        {"_id": 0}
    ).sort("date", -1).to_list(100)
    return {"transactions": docs, "total": len(docs)}
