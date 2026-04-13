import uuid
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Header
from pydantic import BaseModel
from typing import Optional
from app.database import get_db
from app.middleware.auth import get_current_user
from app.services.email_parser import parse_email, generate_email_id
from app.config import settings

router = APIRouter()
logger = logging.getLogger(__name__)


class InboundEmail(BaseModel):
    From: str
    Subject: str
    TextBody: Optional[str] = None
    HtmlBody: Optional[str] = None
    MessageID: Optional[str] = None


@router.post("/email/inbound")
async def inbound_email_webhook(
    body: InboundEmail,
    x_webhook_token: Optional[str] = Header(None),
):
    if settings.POSTMARK_WEBHOOK_TOKEN:
        if x_webhook_token != settings.POSTMARK_WEBHOOK_TOKEN:
            raise HTTPException(401, "Invalid webhook token")

    db = get_db()
    email_id = generate_email_id(
        body.MessageID or f"{body.From}:{body.Subject}",
        body.From,
        body.Subject,
    )

    existing = await db.email_raw.find_one({"email_id": email_id})
    if existing:
        return {"status": "duplicate", "email_id": email_id}

    users = await db.users.find(
        {"notifications.email": True}, {"_id": 0, "user_id": 1}
    ).to_list(1)

    if not users:
        await db.email_raw.insert_one({
            "email_id": email_id,
            "received_at": datetime.now(timezone.utc).isoformat(),
            "sender": body.From,
            "subject": body.Subject,
            "parsed": False,
            "error": "No eligible users found",
        })
        return {"status": "no_users"}

    user_id = users[0]["user_id"]

    result = await parse_email(
        sender=body.From,
        subject=body.Subject,
        body_text=body.TextBody or "",
        body_html=body.HtmlBody or "",
    )

    await db.email_raw.insert_one({
        "email_id": email_id,
        "user_id": user_id,
        "received_at": datetime.now(timezone.utc).isoformat(),
        "sender": body.From,
        "subject": body.Subject,
        "body_preview": (body.TextBody or "")[:300],
        "parsed": result is not None,
        "parse_result": result.__dict__ if result else None,
    })

    if not result:
        return {"status": "unparseable", "email_id": email_id}

    tx_id = f"tx_{uuid.uuid4().hex[:12]}"
    tx = {
        "transaction_id": tx_id,
        "user_id": user_id,
        "amount": result.amount,
        "type": result.tx_type,
        "category": None,
        "subcategory": "",
        "description": result.description,
        "merchant": result.merchant,
        "date": result.date,
        "notes": f"Parsed from: {body.Subject}",
        "tags": ["email-import"],
        "account_id": "",
        "status": "pending_review",
        "source": "email",
        "email_id": email_id,
        "parse_confidence": result.confidence,
        "parsed_by": result.parsed_by,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.transactions.insert_one(tx)
    tx.pop("_id", None)

    logger.info(
        f"Email tx created: {tx_id} | {result.merchant} ${result.amount}")
    return {"status": "created", "transaction_id": tx_id, "confidence": result.confidence}


@router.post("/email/sync")
async def manual_sync(user: dict = Depends(get_current_user)):
    db = get_db()
    connection = await db.email_connections.find_one(
        {"user_id": user["user_id"], "provider": "gmail", "is_active": True},
        {"_id": 0},
    )
    if not connection:
        raise HTTPException(404, "No Gmail connection found")
    await db.email_sync_requests.insert_one({
        "user_id": user["user_id"],
        "requested_at": datetime.now(timezone.utc).isoformat(),
        "status": "pending",
    })
    return {"status": "sync_queued"}


@router.get("/email/status")
async def email_status(user: dict = Depends(get_current_user)):
    db = get_db()
    connections = await db.email_connections.find(
        {"user_id": user["user_id"]},
        {"_id": 0, "encrypted_access_token": 0, "encrypted_refresh_token": 0},
    ).to_list(10)
    pending = await db.transactions.count_documents(
        {"user_id": user["user_id"], "status": "pending_review"}
    )
    return {"connections": connections, "pending_review_count": pending}
