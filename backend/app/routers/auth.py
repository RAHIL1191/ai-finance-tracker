import uuid
import httpx
import logging
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, HTTPException, Request, Response, Depends
from pydantic import BaseModel
from app.database import get_db
from app.middleware.auth import get_current_user

router = APIRouter()
logger = logging.getLogger(__name__)


class SessionRequest(BaseModel):
    session_id: str


class UserPrefsUpdate(BaseModel):
    theme: str | None = None
    currency: str | None = None
    ai_model: str | None = None
    notifications: dict | None = None


@router.post("/auth/session")
async def create_session(body: SessionRequest, response: Response):
    async with httpx.AsyncClient() as client:
        r = await client.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": body.session_id},
            timeout=10,
        )
        if r.status_code != 200:
            raise HTTPException(401, "Invalid session")
        data = r.json()

    email = data["email"]
    name = data.get("name", email.split("@")[0])
    picture = data.get("picture", "")
    session_token = data["session_token"]

    db = get_db()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user = {
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "currency": "CAD",
            "locale": "en-CA",
            "theme": "dark",
            "ai_model": "claude-sonnet-4-5",
            "notifications": {
                "email": True,
                "bill_reminders": True,
                "weekly_report": True,
                "anomaly_alerts": True,
            },
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.users.insert_one(user)
        user.pop("_id", None)
        logger.info(f"New user created: {email}")
    else:
        await db.users.update_one(
            {"email": email},
            {"$set": {"name": name, "picture": picture,
                      "last_login": datetime.now(timezone.utc).isoformat()}},
        )

    expires_at = datetime.now(timezone.utc) + timedelta(days=30)
    await db.user_sessions.insert_one({
        "session_token": session_token,
        "user_id": user["user_id"],
        "expires_at": expires_at,
        "created_at": datetime.now(timezone.utc),
    })

    response.set_cookie(
        "session_token", session_token,
        httponly=True, secure=False, samesite="lax",
        max_age=30 * 24 * 3600,
    )
    return {"user": user, "session_token": session_token}


@router.get("/auth/me")
async def get_me(user: dict = Depends(get_current_user)):
    return user


@router.post("/auth/logout")
async def logout(request: Request, response: Response, user: dict = Depends(get_current_user)):
    token = request.cookies.get("session_token") or \
        request.headers.get("Authorization", "").replace("Bearer ", "")
    db = get_db()
    await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token")
    return {"success": True}


@router.patch("/user/preferences")
async def update_preferences(body: UserPrefsUpdate, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    db = get_db()
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    updated = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return updated
