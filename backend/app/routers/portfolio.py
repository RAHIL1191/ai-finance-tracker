import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.portfolio import PortfolioCreate, PortfolioUpdate

router = APIRouter()


@router.get("/portfolio")
async def list_portfolio(user: dict = Depends(get_current_user)):
    db = get_db()
    docs = await db.portfolio.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(100)
    total_value = sum(d["quantity"] * d["current_price"] for d in docs)
    total_cost = sum(d["quantity"] * d["avg_cost"] for d in docs)
    return {
        "holdings": docs,
        "total_value": round(total_value, 2),
        "total_cost": round(total_cost, 2),
        "total_gain": round(total_value - total_cost, 2),
    }


@router.post("/portfolio")
async def add_holding(body: PortfolioCreate, user: dict = Depends(get_current_user)):
    db = get_db()
    doc = {
        "holding_id": f"holding_{uuid.uuid4().hex[:12]}",
        "user_id": user["user_id"],
        **body.dict(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.portfolio.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.patch("/portfolio/{holding_id}")
async def update_holding(holding_id: str, body: PortfolioUpdate, user: dict = Depends(get_current_user)):
    db = get_db()
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    await db.portfolio.update_one(
        {"holding_id": holding_id, "user_id": user["user_id"]}, {
            "$set": updates}
    )
    return {"success": True}


@router.delete("/portfolio/{holding_id}")
async def delete_holding(holding_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    await db.portfolio.delete_one({"holding_id": holding_id, "user_id": user["user_id"]})
    return {"success": True}
