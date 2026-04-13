import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.networth import NetWorthCreate

router = APIRouter()


@router.get("/networth")
async def list_networth(user: dict = Depends(get_current_user)):
    db = get_db()
    docs = await db.networth.find(
        {"user_id": user["user_id"]}, {"_id": 0}
    ).sort("date", -1).to_list(24)
    return {"snapshots": docs}


@router.post("/networth")
async def create_networth(body: NetWorthCreate, user: dict = Depends(get_current_user)):
    db = get_db()
    total_assets = (
        body.bank_balances + body.investments + body.rrsp + body.tfsa
        + body.real_estate + body.vehicles + body.crypto + body.other_assets
    )
    total_liabilities = (
        body.mortgage + body.heloc + body.car_loans + body.student_loans
        + body.credit_cards + body.line_of_credit + body.other_liabilities
    )
    net_worth = total_assets - total_liabilities
    doc = {
        "nw_id": f"nw_{uuid.uuid4().hex[:12]}",
        "user_id": user["user_id"],
        "date": body.date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        **body.dict(exclude={"date"}),
        "total_assets": round(total_assets, 2),
        "total_liabilities": round(total_liabilities, 2),
        "net_worth": round(net_worth, 2),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.networth.insert_one(doc)
    doc.pop("_id", None)
    return doc
