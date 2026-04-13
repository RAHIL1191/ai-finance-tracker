import uuid
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.budget import BudgetCreate, BudgetUpdate

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/budgets")
async def list_budgets(user: dict = Depends(get_current_user)):
    db = get_db()
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0,
                              second=0, microsecond=0).isoformat()

    docs = await db.budgets.find(
        {"user_id": user["user_id"]}, {"_id": 0}
    ).sort("category", 1).to_list(50)

    # Refresh current_spend for each budget
    for b in docs:
        agg = await db.transactions.aggregate([
            {"$match": {
                "user_id": user["user_id"],
                "category": b["category"],
                "type": "debit",
                "status": "confirmed",
                "date": {"$gte": month_start},
            }},
            {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
        ]).to_list(1)
        b["current_spend"] = round(agg[0]["total"] if agg else 0.0, 2)
        b["percent_used"] = round(
            (b["current_spend"] / b["monthly_limit"]
             * 100) if b["monthly_limit"] > 0 else 0, 1
        )

    return {"budgets": docs}


@router.post("/budgets")
async def create_budget(body: BudgetCreate, user: dict = Depends(get_current_user)):
    db = get_db()
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0,
                              second=0, microsecond=0).isoformat()

    agg = await db.transactions.aggregate([
        {"$match": {
            "user_id": user["user_id"],
            "category": body.category,
            "type": "debit",
            "status": "confirmed",
            "date": {"$gte": month_start},
        }},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
    ]).to_list(1)
    current_spend = round(agg[0]["total"] if agg else 0.0, 2)

    doc = {
        "budget_id": f"budget_{uuid.uuid4().hex[:12]}",
        "user_id": user["user_id"],
        "category": body.category,
        "monthly_limit": body.monthly_limit,
        "current_spend": current_spend,
        "percent_used": round((current_spend / body.monthly_limit * 100) if body.monthly_limit > 0 else 0, 1),
        "period": {"month": now.month, "year": now.year},
        "alert_at": body.alert_at,
        "currency": body.currency,
        "created_at": now.isoformat(),
    }
    await db.budgets.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.patch("/budgets/{budget_id}")
async def update_budget(budget_id: str, body: BudgetUpdate, user: dict = Depends(get_current_user)):
    db = get_db()
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    await db.budgets.update_one(
        {"budget_id": budget_id, "user_id": user["user_id"]}, {"$set": updates}
    )
    return {"success": True}


@router.delete("/budgets/{budget_id}")
async def delete_budget(budget_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    await db.budgets.delete_one({"budget_id": budget_id, "user_id": user["user_id"]})
    return {"success": True}
