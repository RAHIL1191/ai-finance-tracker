from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from app.database import get_db
from app.middleware.auth import get_current_user

router = APIRouter()


class UserPrefsUpdate(BaseModel):
    theme: Optional[str] = None
    currency: Optional[str] = None
    ai_model: Optional[str] = None
    notifications: Optional[dict] = None


@router.patch("/user/preferences")
async def update_preferences(body: UserPrefsUpdate, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    db = get_db()
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    updated = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return updated
