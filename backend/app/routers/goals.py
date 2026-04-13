import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.goal import GoalCreate, GoalUpdate

router = APIRouter()


@router.get("/goals")
async def list_goals(user: dict = Depends(get_current_user)):
    db = get_db()
    docs = await db.goals.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return {"goals": docs}


@router.post("/goals")
async def create_goal(body: GoalCreate, user: dict = Depends(get_current_user)):
    db = get_db()
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "goal_id": f"goal_{uuid.uuid4().hex[:12]}",
        "user_id": user["user_id"],
        **body.dict(),
        "created_at": now,
    }
    await db.goals.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.patch("/goals/{goal_id}")
async def update_goal(goal_id: str, body: GoalUpdate, user: dict = Depends(get_current_user)):
    db = get_db()
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    result = await db.goals.update_one(
        {"goal_id": goal_id, "user_id": user["user_id"]}, {"$set": updates}
    )
    if result.matched_count == 0:
        raise HTTPException(404, "Goal not found")
    return {"success": True}


@router.delete("/goals/{goal_id}")
async def delete_goal(goal_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    await db.goals.delete_one({"goal_id": goal_id, "user_id": user["user_id"]})
    return {"success": True}
