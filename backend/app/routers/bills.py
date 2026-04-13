import uuid
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.bill import BillCreate, BillUpdate

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/bills")
async def list_bills(
    status: str | None = None,
    limit: int | None = None,
    user: dict = Depends(get_current_user),
):
    db = get_db()
    query = {"user_id": user["user_id"]}
    if status:
        query["status"] = status
    cursor = db.bills.find(query, {"_id": 0}).sort("due_date", 1)
    if limit:
        cursor = cursor.limit(limit)
    docs = await cursor.to_list(200)
    return {"bills": docs}


@router.post("/bills")
async def create_bill(body: BillCreate, user: dict = Depends(get_current_user)):
    db = get_db()
    doc = {
        "bill_id": f"bill_{uuid.uuid4().hex[:12]}",
        "user_id": user["user_id"],
        "name": body.name,
        "category": body.category,
        "amount": body.amount,
        "currency": body.currency,
        "due_date": body.due_date,
        "recurrence": body.recurrence,
        "status": "upcoming",
        "autopay": body.autopay,
        "notes": body.notes or "",
        "reminders": {
            "seven_day": body.reminder_seven_day,
            "three_day": body.reminder_three_day,
        },
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.bills.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.patch("/bills/{bill_id}")
async def update_bill(bill_id: str, body: BillUpdate, user: dict = Depends(get_current_user)):
    db = get_db()
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    result = await db.bills.update_one(
        {"bill_id": bill_id, "user_id": user["user_id"]}, {"$set": updates}
    )
    if result.matched_count == 0:
        raise HTTPException(404, "Bill not found")
    return {"success": True}


@router.delete("/bills/{bill_id}")
async def delete_bill(bill_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    result = await db.bills.delete_one({"bill_id": bill_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(404, "Bill not found")
    return {"success": True}
