from datetime import datetime, timezone
from typing import Optional, Dict
from fastapi import APIRouter, Depends, Query
from app.database import get_db
from app.middleware.auth import get_current_user

router = APIRouter()


@router.get("/cashflow")
async def get_cashflow(
    months: int = Query(12, ge=1, le=24),
    calendar_month: Optional[str] = None,
    user: dict = Depends(get_current_user),
):
    db = get_db()
    now = datetime.now(timezone.utc)
    monthly_data = []

    for i in range(months - 1, -1, -1):
        m = now.month - i
        y = now.year
        while m <= 0:
            m += 12
            y -= 1
        month_start = datetime(y, m, 1, tzinfo=timezone.utc)
        month_end = datetime(
            y + 1, 1, 1, tzinfo=timezone.utc) if m == 12 else datetime(y, m + 1, 1, tzinfo=timezone.utc)
        txns = await db.transactions.find({
            "user_id": user["user_id"], "status": "confirmed",
            "date": {"$gte": month_start.isoformat(), "$lt": month_end.isoformat()},
        }, {"_id": 0}).to_list(5000)
        income = sum(t["amount"] for t in txns if t.get("type") == "credit")
        expense = sum(t["amount"] for t in txns if t.get("type") == "debit")
        monthly_data.append({
            "month": f"{y}-{m:02d}",
            "label": month_start.strftime("%b"),
            "full_label": month_start.strftime("%B %Y"),
            "income": round(income, 2),
            "expense": round(expense, 2),
            "net": round(income - expense, 2),
        })

    if calendar_month:
        try:
            cal_y, cal_m = int(calendar_month[:4]), int(calendar_month[5:7])
        except Exception:
            cal_y, cal_m = now.year, now.month
    else:
        cal_y, cal_m = now.year, now.month

    cal_start = datetime(cal_y, cal_m, 1, tzinfo=timezone.utc)
    cal_end = datetime(cal_y + 1, 1, 1, tzinfo=timezone.utc) if cal_m == 12 else datetime(
        cal_y, cal_m + 1, 1, tzinfo=timezone.utc)
    cal_txns = await db.transactions.find({
        "user_id": user["user_id"], "status": "confirmed",
        "date": {"$gte": cal_start.isoformat(), "$lt": cal_end.isoformat()},
    }, {"_id": 0}).to_list(5000)

    daily: Dict[str, Dict[str, float]] = {}
    for t in cal_txns:
        day = t.get("date", "")[:10]
        if not day:
            continue
        if day not in daily:
            daily[day] = {"income": 0.0, "expense": 0.0}
        if t.get("type") == "credit":
            daily[day]["income"] += t["amount"]
        else:
            daily[day]["expense"] += t["amount"]
    for day in daily:
        daily[day] = {k: round(v, 2) for k, v in daily[day].items()}

    return {
        "monthly": monthly_data,
        "daily": daily,
        "calendar_month_label": cal_start.strftime("%B %Y"),
    }


@router.get("/analytics")
async def get_analytics(user: dict = Depends(get_current_user)):
    db = get_db()
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0,
                              second=0, microsecond=0).isoformat()

    txns = await db.transactions.find({
        "user_id": user["user_id"],
        "status": "confirmed",
        "date": {"$gte": month_start},
    }, {"_id": 0}).to_list(5000)

    by_category: Dict[str, float] = {}
    monthly_income = 0.0
    monthly_expense = 0.0

    for t in txns:
        cat = t.get("category", "Other")
        amt = t.get("amount", 0)
        if t.get("type") == "debit":
            by_category[cat] = round(by_category.get(cat, 0) + amt, 2)
            monthly_expense += amt
        else:
            monthly_income += amt

    spending_by_category = [
        {"category": k, "amount": v, "percent": round(
            v / monthly_expense * 100, 1) if monthly_expense > 0 else 0}
        for k, v in sorted(by_category.items(), key=lambda x: x[1], reverse=True)
    ]

    # Last 6 months summary
    monthly_summary = []
    for i in range(5, -1, -1):
        m = now.month - i
        y = now.year
        while m <= 0:
            m += 12
            y -= 1
        ms = datetime(y, m, 1, tzinfo=timezone.utc)
        me = datetime(y + 1, 1, 1, tzinfo=timezone.utc) if m == 12 else datetime(y,
                                                                                 m + 1, 1, tzinfo=timezone.utc)
        mt = await db.transactions.find({
            "user_id": user["user_id"], "status": "confirmed",
            "date": {"$gte": ms.isoformat(), "$lt": me.isoformat()},
        }, {"_id": 0}).to_list(5000)
        inc = sum(t["amount"] for t in mt if t.get("type") == "credit")
        exp = sum(t["amount"] for t in mt if t.get("type") == "debit")
        monthly_summary.append({
            "month": ms.strftime("%b %Y"),
            "income": round(inc, 2),
            "expense": round(exp, 2),
            "net": round(inc - exp, 2),
        })

    return {
        "spending_by_category": spending_by_category,
        "monthly_summary": monthly_summary,
        "current_month": {
            "income": round(monthly_income, 2),
            "expense": round(monthly_expense, 2),
            "net": round(monthly_income - monthly_expense, 2),
        },
    }
