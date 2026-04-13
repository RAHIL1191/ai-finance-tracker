import asyncio
import logging
import resend
from datetime import datetime, timezone, timedelta
from typing import Dict
from app.database import get_db
from app.config import settings

logger = logging.getLogger(__name__)


def generate_digest_html(name, total_spent, top_cats, bills, budgets, week_str):
    cats_html = "".join(
        f"<tr><td>{cat}</td><td>${amt:,.2f}</td></tr>" for cat, amt in top_cats
    )
    bills_html = "".join(
        f"<li>{b.get('name')} — ${b.get('amount', 0):,.2f} due {b.get('due_date', '')}</li>"
        for b in bills
    )
    return f"""
    <html><body style="font-family:sans-serif;max-width:600px;margin:auto;padding:24px">
    <h2 style="color:#2563eb">FinSight Weekly Digest</h2>
    <p>Hi {name}, here's your week ending {week_str}:</p>
    <h3>Total Spent: ${total_spent:,.2f}</h3>
    <h4>Top Categories</h4>
    <table border="1" cellpadding="8" style="border-collapse:collapse;width:100%">
    <tr><th>Category</th><th>Amount</th></tr>{cats_html}</table>
    <h4>Upcoming Bills</h4><ul>{bills_html or '<li>None</li>'}</ul>
    </body></html>
    """


async def send_digest_for_user(user: dict):
    if not settings.RESEND_API_KEY:
        raise ValueError("Resend API key not configured")
    db = get_db()
    now = datetime.now(timezone.utc)
    week_start = (now - timedelta(days=7)).isoformat()
    txns = await db.transactions.find({
        "user_id": user["user_id"], "type": "debit", "status": "confirmed",
        "date": {"$gte": week_start},
    }, {"_id": 0}).to_list(200)
    total_spent = sum(t["amount"] for t in txns)
    by_cat: Dict[str, float] = {}
    for t in txns:
        cat = t.get("category", "Other")
        by_cat[cat] = by_cat.get(cat, 0) + t["amount"]
    top_cats = sorted(by_cat.items(), key=lambda x: x, reverse=True)[:5][1]
    bills = await db.bills.find({
        "user_id": user["user_id"], "status": "upcoming",
        "due_date": {
            "$gte": now.strftime("%Y-%m-%d"),
            "$lte": (now + timedelta(days=14)).strftime("%Y-%m-%d"),
        },
    }, {"_id": 0}).to_list(10)
    budgets = await db.budgets.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(10)
    week_str = now.strftime("%B %d, %Y")
    html = generate_digest_html(
        user.get("name", "there"), total_spent, top_cats, bills, budgets, week_str)

    await asyncio.to_thread(resend.Emails.send, {
        "from": f"FinSight <{settings.SENDER_EMAIL}>",
        "to": [user["email"]],
        "subject": f"Your FinSight Weekly Digest — {week_str}",
        "html": html,
    })


async def weekly_digest_scheduler():
    while True:
        try:
            now = datetime.now(timezone.utc)
            days_to_monday = (7 - now.weekday()) % 7 or 7
            next_run = (now + timedelta(days=days_to_monday)).replace(
                hour=9, minute=0, second=0, microsecond=0
            )
            wait_secs = (next_run - now).total_seconds()
            logger.info(f"Weekly digest next run in {wait_secs / 3600:.1f}h")
            await asyncio.sleep(wait_secs)
            db = get_db()
            users = await db.users.find(
                {"notifications.weekly_report": True}, {"_id": 0}
            ).to_list(5000)
            for u in users:
                try:
                    await send_digest_for_user(u)
                except Exception as e:
                    logger.error(f"Digest failed for {u['email']}: {e}")
        except Exception as e:
            logger.error(f"Digest scheduler error: {e}")
            await asyncio.sleep(3600)
