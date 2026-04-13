import uuid
import json
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.database import get_db
from app.middleware.auth import get_current_user
from app.services.ai_helper import call_ai

router = APIRouter()
logger = logging.getLogger(__name__)

AI_SYSTEM = """You are FinSight, a personal finance AI assistant. 
You have access to the user's financial data through context provided.
Give specific, actionable advice. Be concise. Format numbers as currency.
Never make up data — only use what's in the context."""


class ChatMessage(BaseModel):
    message: str


@router.post("/ai/chat")
async def chat(body: ChatMessage, user: dict = Depends(get_current_user)):
    db = get_db()
    session_id = f"chat_{user['user_id']}"

    # Build context from recent data
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0,
                              second=0, microsecond=0).isoformat()
    txns = await db.transactions.find(
        {"user_id": user["user_id"], "status": "confirmed",
            "date": {"$gte": month_start}},
        {"_id": 0}
    ).sort("date", -1).to_list(50)
    budgets = await db.budgets.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(20)
    bills = await db.bills.find({"user_id": user["user_id"], "status": "upcoming"}, {"_id": 0}).to_list(10)

    context = f"""
User: {user['name']} | Currency: {user.get('currency', 'CAD')}
This month transactions ({len(txns)} total): {json.dumps(txns[:10], default=str)}
Budgets: {json.dumps(budgets, default=str)}
Upcoming bills: {json.dumps(bills, default=str)}
"""
    full_prompt = f"Context:\n{context}\n\nUser question: {body.message}"

    response = await call_ai(AI_SYSTEM, full_prompt, session_id)
    if not response:
        raise HTTPException(
            503, "AI service unavailable — check EMERGENT_LLM_KEY in .env")

    # Save to history
    await db.chat_history.insert_one({
        "user_id": user["user_id"],
        "role": "user",
        "content": body.message,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    await db.chat_history.insert_one({
        "user_id": user["user_id"],
        "role": "assistant",
        "content": response,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    return {"response": response}


@router.get("/ai/chat/history")
async def chat_history(user: dict = Depends(get_current_user)):
    db = get_db()
    history = await db.chat_history.find(
        {"user_id": user["user_id"]}, {"_id": 0}
    ).sort("timestamp", -1).limit(50).to_list(50)
    return {"history": list(reversed(history))}


@router.delete("/ai/chat/history")
async def clear_history(user: dict = Depends(get_current_user)):
    db = get_db()
    await db.chat_history.delete_many({"user_id": user["user_id"]})
    return {"success": True}


@router.post("/ai/insights")
async def get_insights(user: dict = Depends(get_current_user)):
    db = get_db()
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0,
                              second=0, microsecond=0).isoformat()
    txns = await db.transactions.find(
        {"user_id": user["user_id"], "status": "confirmed",
            "date": {"$gte": month_start}},
        {"_id": 0}
    ).to_list(200)
    budgets = await db.budgets.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(20)

    prompt = f"""Analyze this financial data and return exactly 3 insights as JSON array.
Each insight: {{"title": "...", "description": "...", "type": "warning|tip|positive"}}

Transactions this month: {json.dumps(txns[:30], default=str)}
Budgets: {json.dumps(budgets, default=str)}

Return ONLY the JSON array, no other text."""

    resp = await call_ai("You are a financial analyst. Return only valid JSON.", prompt)
    try:
        cleaned = resp.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
        insights = json.loads(cleaned)
    except Exception:
        insights = [{"title": "Keep tracking",
                     "description": "Add more transactions to get insights.", "type": "tip"}]

    return {"insights": insights}
