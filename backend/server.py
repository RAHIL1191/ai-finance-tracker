from fastapi import FastAPI, APIRouter, Depends, HTTPException, Request, Response, Query
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime, timezone, timedelta
import os, uuid, json, logging, httpx, asyncio, resend
from pathlib import Path
from dotenv import load_dotenv
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')
AI_MODEL = os.environ.get('AI_MODEL', 'gpt-5.2')
AI_PROVIDER = os.environ.get('AI_PROVIDER', 'openai')
RESEND_API_KEY = os.environ.get('RESEND_API_KEY', '')
SENDER_EMAIL = os.environ.get('SENDER_EMAIL', 'onboarding@resend.dev')

if RESEND_API_KEY:
    resend.api_key = RESEND_API_KEY

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI()
api_router = APIRouter(prefix="/api")

app.add_middleware(
    CORSMiddleware, allow_credentials=True,
    allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ─── MODELS ───────────────────────────────────────────────────────────────────

class TransactionCreate(BaseModel):
    amount: float
    type: str = "debit"
    category: Optional[str] = None
    subcategory: Optional[str] = None
    description: str
    merchant: Optional[str] = None
    date: Optional[str] = None
    notes: Optional[str] = None
    tags: List[str] = []
    account_id: Optional[str] = None

class AccountCreate(BaseModel):
    name: str
    institution: str = ""
    type: str = "checking"
    balance: float = 0.0
    currency: str = "CAD"
    color: str = "#2563eb"
    notes: str = ""

class AccountUpdate(BaseModel):
    name: Optional[str] = None
    institution: Optional[str] = None
    type: Optional[str] = None
    balance: Optional[float] = None
    currency: Optional[str] = None
    color: Optional[str] = None
    notes: Optional[str] = None

class TransactionUpdate(BaseModel):
    amount: Optional[float] = None
    type: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    merchant: Optional[str] = None
    date: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = None

class BillCreate(BaseModel):
    name: str
    category: str
    amount: float
    currency: str = "CAD"
    due_date: str
    recurrence: str = "monthly"
    autopay: bool = False
    notes: Optional[str] = None
    reminder_seven_day: bool = True
    reminder_three_day: bool = True

class BillUpdate(BaseModel):
    name: Optional[str] = None
    amount: Optional[float] = None
    due_date: Optional[str] = None
    status: Optional[str] = None
    recurrence: Optional[str] = None
    autopay: Optional[bool] = None
    notes: Optional[str] = None

class NetWorthCreate(BaseModel):
    date: Optional[str] = None
    bank_balances: float = 0
    investments: float = 0
    rrsp: float = 0
    tfsa: float = 0
    real_estate: float = 0
    vehicles: float = 0
    crypto: float = 0
    other_assets: float = 0
    mortgage: float = 0
    heloc: float = 0
    car_loans: float = 0
    student_loans: float = 0
    credit_cards: float = 0
    line_of_credit: float = 0
    other_liabilities: float = 0

class BudgetCreate(BaseModel):
    category: str
    monthly_limit: float
    currency: str = "CAD"
    alert_at: int = 80

class GoalCreate(BaseModel):
    name: str
    description: Optional[str] = None
    target_amount: float
    current_amount: float = 0
    monthly_contribution: float
    deadline: Optional[str] = None
    category: str = "Savings"

class PortfolioCreate(BaseModel):
    symbol: str
    name: str
    quantity: float
    avg_cost: float
    current_price: float
    asset_type: str = "stock"
    exchange: Optional[str] = None
    sector: Optional[str] = None

class PortfolioUpdate(BaseModel):
    quantity: Optional[float] = None
    avg_cost: Optional[float] = None
    current_price: Optional[float] = None
    asset_type: Optional[str] = None

class ChatMessage(BaseModel):
    message: str
    session_id: Optional[str] = None

class UserPreferences(BaseModel):
    currency: Optional[str] = None
    locale: Optional[str] = None
    theme: Optional[str] = None
    ai_model: Optional[str] = None
    notifications: Optional[dict] = None

# ─── AUTH HELPERS ─────────────────────────────────────────────────────────────

async def get_current_user(request: Request) -> dict:
    session_token = request.cookies.get('session_token')
    if not session_token:
        auth_header = request.headers.get('Authorization', '')
        session_token = auth_header.replace('Bearer ', '') if auth_header else None
    if not session_token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    session = await db.user_sessions.find_one({"session_token": session_token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Session not found")
    expires_at = session["expires_at"]
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session expired")
    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

# ─── AI HELPER ────────────────────────────────────────────────────────────────

async def call_ai(system_message: str, user_prompt: str, session_id: str = None) -> str:
    if not EMERGENT_LLM_KEY:
        return ""
    sid = session_id or f"finsight_{uuid.uuid4().hex}"
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=sid,
            system_message=system_message
        ).with_model(AI_PROVIDER, AI_MODEL)
        response = await chat.send_message(UserMessage(text=user_prompt))
        return response
    except Exception as e:
        logger.error(f"AI error: {e}")
        return ""

# ─── SEED DATA ─────────────────────────────────────────────────────────────────

async def seed_demo_data(user_id: str):
    now = datetime.now(timezone.utc)
    # Transactions
    tx_data = [
        {"description": "Tim Hortons", "amount": 8.50, "type": "debit", "category": "Food & Dining", "merchant": "Tim Hortons", "date": (now - timedelta(days=1)).isoformat(), "status": "confirmed"},
        {"description": "Netflix Subscription", "amount": 20.99, "type": "debit", "category": "Entertainment", "merchant": "Netflix", "date": (now - timedelta(days=3)).isoformat(), "status": "confirmed"},
        {"description": "Salary - ABC Corp", "amount": 4200.00, "type": "credit", "category": "Income", "merchant": "ABC Corp", "date": (now - timedelta(days=5)).isoformat(), "status": "confirmed"},
        {"description": "Superstore Groceries", "amount": 142.35, "type": "debit", "category": "Food & Dining", "merchant": "Loblaws", "date": (now - timedelta(days=6)).isoformat(), "status": "confirmed"},
        {"description": "TTC Monthly Pass", "amount": 156.00, "type": "debit", "category": "Transportation", "merchant": "TTC", "date": (now - timedelta(days=7)).isoformat(), "status": "confirmed"},
        {"description": "Amazon Purchase", "amount": 67.43, "type": "debit", "category": "Shopping", "merchant": "Amazon", "date": (now - timedelta(days=9)).isoformat(), "status": "confirmed"},
        {"description": "Scotiabank Transfer", "amount": 500.00, "type": "credit", "category": "Transfers", "merchant": "Scotiabank", "date": (now - timedelta(days=10)).isoformat(), "status": "confirmed"},
        {"description": "Rogers Wireless", "amount": 89.99, "type": "debit", "category": "Bills & Utilities", "merchant": "Rogers", "date": (now - timedelta(days=12)).isoformat(), "status": "confirmed"},
        {"description": "Goodlife Fitness", "amount": 49.99, "type": "debit", "category": "Health & Fitness", "merchant": "Goodlife", "date": (now - timedelta(days=14)).isoformat(), "status": "confirmed"},
        {"description": "Shoppers Drug Mart", "amount": 34.20, "type": "debit", "category": "Health & Fitness", "merchant": "Shoppers", "date": (now - timedelta(days=15)).isoformat(), "status": "confirmed"},
        {"description": "Uber Eats", "amount": 42.00, "type": "debit", "category": "Food & Dining", "merchant": "Uber Eats", "date": (now - timedelta(days=16)).isoformat(), "status": "pending_review"},
        {"description": "LCBO Purchase", "amount": 56.78, "type": "debit", "category": "Shopping", "merchant": "LCBO", "date": (now - timedelta(days=20)).isoformat(), "status": "confirmed"},
        {"description": "Salary - ABC Corp", "amount": 4200.00, "type": "credit", "category": "Income", "merchant": "ABC Corp", "date": (now - timedelta(days=35)).isoformat(), "status": "confirmed"},
        {"description": "Hydro One", "amount": 98.45, "type": "debit", "category": "Bills & Utilities", "merchant": "Hydro One", "date": (now - timedelta(days=22)).isoformat(), "status": "confirmed"},
        {"description": "Cineplex Movies", "amount": 28.50, "type": "debit", "category": "Entertainment", "merchant": "Cineplex", "date": (now - timedelta(days=25)).isoformat(), "status": "confirmed"},
    ]
    for tx in tx_data:
        tx_id = f"tx_{uuid.uuid4().hex[:12]}"
        await db.transactions.insert_one({
            "transaction_id": tx_id,
            "user_id": user_id,
            "amount": tx["amount"],
            "type": tx["type"],
            "category": tx["category"],
            "subcategory": "",
            "description": tx["description"],
            "merchant": tx.get("merchant", ""),
            "date": tx["date"],
            "source": "manual",
            "status": tx.get("status", "confirmed"),
            "currency": "CAD",
            "tags": [],
            "notes": "",
            "created_at": datetime.now(timezone.utc)
        })
    # Bills
    bills_data = [
        {"name": "Rogers Wireless", "category": "Bills & Utilities", "amount": 89.99, "due_date": (now + timedelta(days=3)).strftime("%Y-%m-%d"), "recurrence": "monthly", "status": "upcoming"},
        {"name": "Hydro One", "category": "Bills & Utilities", "amount": 98.45, "due_date": (now + timedelta(days=10)).strftime("%Y-%m-%d"), "recurrence": "monthly", "status": "upcoming"},
        {"name": "Netflix", "category": "Entertainment", "amount": 20.99, "due_date": (now - timedelta(days=2)).strftime("%Y-%m-%d"), "recurrence": "monthly", "status": "overdue"},
        {"name": "Goodlife Fitness", "category": "Health & Fitness", "amount": 49.99, "due_date": (now + timedelta(days=18)).strftime("%Y-%m-%d"), "recurrence": "monthly", "status": "upcoming"},
    ]
    for bill in bills_data:
        bill_id = f"bill_{uuid.uuid4().hex[:12]}"
        await db.bills.insert_one({
            "bill_id": bill_id,
            "user_id": user_id,
            "name": bill["name"],
            "category": bill["category"],
            "amount": bill["amount"],
            "currency": "CAD",
            "due_date": bill["due_date"],
            "recurrence": bill["recurrence"],
            "status": bill["status"],
            "autopay": False,
            "notes": "",
            "created_at": datetime.now(timezone.utc)
        })
    # Net worth
    nw_id = f"nw_{uuid.uuid4().hex[:12]}"
    assets = {"bank_balances": 12500.0, "investments": 45000.0, "rrsp": 28000.0, "tfsa": 15000.0, "real_estate": 650000.0, "vehicles": 18000.0, "crypto": 3200.0, "other": 0.0}
    liabilities = {"mortgage": 480000.0, "heloc": 0.0, "car_loans": 8500.0, "student_loans": 0.0, "credit_cards": 2100.0, "line_of_credit": 0.0, "other": 0.0}
    net_worth = sum(assets.values()) - sum(liabilities.values())
    await db.networth.insert_one({
        "networth_id": nw_id, "user_id": user_id,
        "date": (now - timedelta(days=30)).strftime("%Y-%m-%d"),
        "currency": "CAD", "assets": assets, "liabilities": liabilities,
        "net_worth": net_worth, "created_at": datetime.now(timezone.utc)
    })
    # Add second NW snapshot
    assets2 = {**assets, "bank_balances": 11000.0, "investments": 43000.0}
    liabilities2 = {**liabilities, "credit_cards": 2800.0}
    await db.networth.insert_one({
        "networth_id": f"nw_{uuid.uuid4().hex[:12]}", "user_id": user_id,
        "date": (now - timedelta(days=60)).strftime("%Y-%m-%d"),
        "currency": "CAD", "assets": assets2, "liabilities": liabilities2,
        "net_worth": sum(assets2.values()) - sum(liabilities2.values()),
        "created_at": datetime.now(timezone.utc)
    })
    # Budgets
    budgets_data = [
        {"category": "Food & Dining", "monthly_limit": 600.0, "current_spend": 193.05},
        {"category": "Entertainment", "monthly_limit": 150.0, "current_spend": 69.48},
        {"category": "Transportation", "monthly_limit": 200.0, "current_spend": 156.0},
        {"category": "Shopping", "monthly_limit": 300.0, "current_spend": 124.21},
    ]
    for b in budgets_data:
        await db.budgets.insert_one({
            "budget_id": f"budget_{uuid.uuid4().hex[:12]}", "user_id": user_id,
            "category": b["category"], "monthly_limit": b["monthly_limit"],
            "current_spend": b["current_spend"], "currency": "CAD",
            "period": {"month": now.month, "year": now.year}, "alert_at": 80,
            "created_at": datetime.now(timezone.utc)
        })
    # Goals
    goals_data = [
        {"name": "Emergency Fund", "target_amount": 20000.0, "current_amount": 12500.0, "monthly_contribution": 500.0, "category": "Savings"},
        {"name": "Vacation Fund", "target_amount": 5000.0, "current_amount": 1200.0, "monthly_contribution": 300.0, "category": "Travel"},
    ]
    for g in goals_data:
        months = max(1, int((g["target_amount"] - g["current_amount"]) / g["monthly_contribution"]))
        projected = (now + timedelta(days=30 * months)).strftime("%Y-%m-%d")
        await db.goals.insert_one({
            "goal_id": f"goal_{uuid.uuid4().hex[:12]}", "user_id": user_id,
            "name": g["name"], "description": "", "target_amount": g["target_amount"],
            "current_amount": g["current_amount"], "monthly_contribution": g["monthly_contribution"],
            "category": g["category"], "currency": "CAD", "status": "active",
            "ai_projection": {"months_to_goal": months, "projected_date": projected, "advice": "Stay consistent with your monthly contributions.", "last_calculated": now.isoformat()},
            "created_at": datetime.now(timezone.utc)
        })
    # Portfolio
    portfolio_data = [
        {"symbol": "XEQT.TO", "name": "iShares Core Equity ETF", "quantity": 120, "avg_cost": 29.50, "current_price": 32.80, "asset_type": "etf", "exchange": "TSX"},
        {"symbol": "VFV.TO", "name": "Vanguard S&P 500 ETF", "quantity": 85, "avg_cost": 118.20, "current_price": 131.45, "asset_type": "etf", "exchange": "TSX"},
        {"symbol": "BTC-CAD", "name": "Bitcoin", "quantity": 0.15, "avg_cost": 55000.0, "current_price": 89000.0, "asset_type": "crypto", "exchange": "Kraken"},
        {"symbol": "SHOP.TO", "name": "Shopify Inc.", "quantity": 25, "avg_cost": 95.40, "current_price": 112.80, "asset_type": "stock", "exchange": "TSX"},
    ]
    for p in portfolio_data:
        market_value = p["quantity"] * p["current_price"]
        cost_basis = p["quantity"] * p["avg_cost"]
        gain_loss = market_value - cost_basis
        gain_loss_pct = (gain_loss / cost_basis * 100) if cost_basis > 0 else 0
        await db.portfolio.insert_one({
            "holding_id": f"holding_{uuid.uuid4().hex[:12]}", "user_id": user_id,
            "symbol": p["symbol"], "name": p["name"], "quantity": p["quantity"],
            "avg_cost": p["avg_cost"], "current_price": p["current_price"],
            "market_value": round(market_value, 2), "gain_loss": round(gain_loss, 2),
            "gain_loss_percent": round(gain_loss_pct, 2), "currency": "CAD",
            "asset_type": p["asset_type"], "exchange": p.get("exchange", ""),
            "sector": "", "last_updated": datetime.now(timezone.utc).isoformat(),
            "created_at": datetime.now(timezone.utc)
        })

# ─── EMAIL HELPERS ─────────────────────────────────────────────────────────────

def generate_digest_html(user_name: str, total_spent: float, top_cats: list, bills: list, budgets: list, week_str: str) -> str:
    cat_rows = "".join([
        f'<tr><td style="padding:8px 0;color:#374151;">{cat}</td>'
        f'<td style="padding:8px 0;text-align:right;font-weight:600;color:#111827;">${amt:.2f} CAD</td></tr>'
        for cat, amt in top_cats
    ]) if top_cats else ""

    bill_rows = "".join([
        f'<tr><td style="padding:8px 0;color:#374151;">{b["name"]}</td>'
        f'<td style="padding:8px 0;text-align:right;color:#EF4444;">${b["amount"]:.2f} CAD</td>'
        f'<td style="padding:8px 0;text-align:right;color:#6B7280;">{b.get("due_date","")}</td></tr>'
        for b in bills[:5]
    ]) if bills else ""

    budget_bars = ""
    for b in budgets[:5]:
        pct = min(100, (b.get('current_spend', 0) / max(b.get('monthly_limit', 1), 0.01)) * 100)
        bar_color = '#EF4444' if pct >= 90 else '#F59E0B' if pct >= 75 else '#10B981'
        budget_bars += (
            f'<div style="margin-bottom:12px;">'
            f'<div style="display:flex;justify-content:space-between;margin-bottom:4px;">'
            f'<span style="color:#374151;">{b["category"]}</span>'
            f'<span style="color:#6B7280;">${b.get("current_spend",0):.2f} / ${b["monthly_limit"]:.2f}</span></div>'
            f'<div style="background:#E5E7EB;border-radius:4px;height:8px;">'
            f'<div style="background:{bar_color};border-radius:4px;height:8px;width:{pct:.0f}%;"></div></div></div>'
        )

    cats_section = f'''<div style="padding:0 24px 20px;">
      <h2 style="font-size:16px;font-weight:700;color:#111827;margin:0 0 12px;">Top Spending Categories</h2>
      <table style="width:100%;border-collapse:collapse;">{cat_rows}</table></div>''' if cat_rows else ""

    bills_section = f'''<div style="padding:0 24px 20px;">
      <h2 style="font-size:16px;font-weight:700;color:#111827;margin:0 0 12px;">⏰ Upcoming Bills</h2>
      <table style="width:100%;border-collapse:collapse;">{bill_rows}</table></div>''' if bill_rows else ""

    budget_section = f'''<div style="padding:0 24px 20px;">
      <h2 style="font-size:16px;font-weight:700;color:#111827;margin:0 0 12px;">📈 Budget Status</h2>
      {budget_bars}</div>''' if budget_bars else ""

    return f"""<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F3F4F6;margin:0;padding:20px;">
<div style="max-width:600px;margin:0 auto;background:white;border-radius:16px;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,0.05);">
<div style="background:linear-gradient(135deg,#1d4ed8,#2563eb);padding:32px 24px;text-align:center;">
  <h1 style="color:white;margin:0;font-size:28px;font-weight:700;">📊 FinSight</h1>
  <p style="color:rgba(255,255,255,0.85);margin:8px 0 0;font-size:15px;">Weekly Spending Summary · {week_str}</p></div>
<div style="padding:24px 24px 0;">
  <p style="font-size:16px;color:#111827;margin:0;">Hi {user_name}! 👋</p>
  <p style="color:#6B7280;margin:8px 0 0;">Here's your weekly financial overview.</p></div>
<div style="margin:20px 24px;background:#EFF6FF;border-radius:12px;padding:20px;text-align:center;">
  <p style="color:#2563eb;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;margin:0 0 8px;">Total Spent This Week</p>
  <p style="color:#111827;font-size:36px;font-weight:700;margin:0;">${total_spent:.2f} <span style="font-size:16px;font-weight:500;color:#6B7280;">CAD</span></p></div>
{cats_section}{bills_section}{budget_section}
<div style="margin:24px;padding:16px;background:#F9FAFB;border-radius:12px;text-align:center;">
  <p style="color:#6B7280;font-size:13px;margin:0;">Powered by <strong>FinSight</strong> · Your Canadian Finance Companion 🇨🇦</p>
  <p style="color:#9CA3AF;font-size:12px;margin:8px 0 0;">You're receiving this because weekly reports are enabled in your settings.</p>
</div></div></body></html>"""


async def send_digest_for_user(user: dict):
    """Build and send a weekly digest email for a single user."""
    if not RESEND_API_KEY:
        raise ValueError("Resend API key not configured")
    now = datetime.now(timezone.utc)
    week_start = (now - timedelta(days=7)).isoformat()
    txns = await db.transactions.find({
        "user_id": user["user_id"], "type": "debit", "status": "confirmed",
        "date": {"$gte": week_start}
    }, {"_id": 0}).to_list(200)
    total_spent = sum(t["amount"] for t in txns)
    by_cat: Dict[str, float] = {}
    for t in txns:
        cat = t.get("category", "Other")
        by_cat[cat] = by_cat.get(cat, 0) + t["amount"]
    top_cats = sorted(by_cat.items(), key=lambda x: x[1], reverse=True)[:5]
    bills = await db.bills.find({
        "user_id": user["user_id"], "status": "upcoming",
        "due_date": {"$gte": now.strftime("%Y-%m-%d"), "$lte": (now + timedelta(days=14)).strftime("%Y-%m-%d")}
    }, {"_id": 0}).to_list(10)
    budgets = await db.budgets.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(10)
    week_str = now.strftime("%B %d, %Y")
    html = generate_digest_html(user.get("name", "there"), total_spent, top_cats, bills, budgets, week_str)
    params = {
        "from": f"FinSight <{SENDER_EMAIL}>",
        "to": [user["email"]],
        "subject": f"Your FinSight Weekly Digest — {week_str}",
        "html": html,
    }
    await asyncio.to_thread(resend.Emails.send, params)


async def weekly_digest_scheduler():
    """Background task: send weekly digest every Monday at 9am UTC."""
    while True:
        try:
            now = datetime.now(timezone.utc)
            days_to_monday = (7 - now.weekday()) % 7
            if days_to_monday == 0 and now.hour >= 9:
                days_to_monday = 7
            next_run = (now + timedelta(days=days_to_monday)).replace(hour=9, minute=0, second=0, microsecond=0)
            wait_secs = (next_run - now).total_seconds()
            logger.info(f"Weekly digest next run in {wait_secs/3600:.1f}h at {next_run}")
            await asyncio.sleep(wait_secs)
            users = await db.users.find({"notifications.weekly_report": True}, {"_id": 0}).to_list(5000)
            logger.info(f"Sending weekly digest to {len(users)} users")
            for u in users:
                try:
                    await send_digest_for_user(u)
                    logger.info(f"Digest sent to {u['email']}")
                except Exception as e:
                    logger.error(f"Digest failed for {u['email']}: {e}")
        except Exception as e:
            logger.error(f"Weekly digest scheduler error: {e}")
            await asyncio.sleep(3600)


# ─── EMAIL ROUTES ───────────────────────────────────────────────────────────────

@api_router.post("/email/digest")
async def send_email_digest(user: dict = Depends(get_current_user)):
    if not RESEND_API_KEY:
        raise HTTPException(503, "Email service not configured")
    try:
        await send_digest_for_user(user)
        return {"success": True, "message": f"Weekly digest sent to {user['email']}"}
    except Exception as e:
        logger.error(f"Email digest error: {e}")
        raise HTTPException(500, f"Failed to send digest: {str(e)}")




# ─── ACCOUNT ROUTES ────────────────────────────────────────────────────────────

@api_router.get("/accounts")
async def list_accounts(user: dict = Depends(get_current_user)):
    accounts = await db.accounts.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", 1).to_list(100)
    for acc in accounts:
        acc["tx_count"] = await db.transactions.count_documents({"user_id": user["user_id"], "account_id": acc["account_id"]})
    return {"accounts": accounts}

@api_router.post("/accounts")
async def create_account(body: AccountCreate, user: dict = Depends(get_current_user)):
    now_str = datetime.now(timezone.utc).isoformat()
    doc = {
        "account_id": f"acc_{uuid.uuid4().hex[:12]}",
        "user_id": user["user_id"],
        **body.dict(),
        "last_updated": now_str,
        "created_at": now_str,
    }
    await db.accounts.insert_one(doc)
    doc.pop("_id", None)
    doc["tx_count"] = 0
    return doc

@api_router.patch("/accounts/{account_id}")
async def update_account(account_id: str, body: AccountUpdate, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.dict().items() if v is not None}
    updates["last_updated"] = datetime.now(timezone.utc).isoformat()
    await db.accounts.update_one({"account_id": account_id, "user_id": user["user_id"]}, {"$set": updates})
    doc = await db.accounts.find_one({"account_id": account_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Account not found")
    doc["tx_count"] = await db.transactions.count_documents({"user_id": user["user_id"], "account_id": account_id})
    return doc

@api_router.delete("/accounts/{account_id}")
async def delete_account(account_id: str, user: dict = Depends(get_current_user)):
    await db.accounts.delete_one({"account_id": account_id, "user_id": user["user_id"]})
    return {"success": True}


# ─── CASHFLOW ROUTE ─────────────────────────────────────────────────────────────

@api_router.get("/cashflow")
async def get_cashflow(
    months: int = 12,
    calendar_month: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    now = datetime.now(timezone.utc)
    monthly_data = []

    for i in range(months - 1, -1, -1):
        m = now.month - i
        y = now.year
        while m <= 0:
            m += 12
            y -= 1
        month_start = datetime(y, m, 1, tzinfo=timezone.utc)
        month_end = datetime(y + 1, 1, 1, tzinfo=timezone.utc) if m == 12 else datetime(y, m + 1, 1, tzinfo=timezone.utc)
        txns = await db.transactions.find({
            "user_id": user["user_id"], "status": "confirmed",
            "date": {"$gte": month_start.isoformat(), "$lt": month_end.isoformat()}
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
    cal_end = datetime(cal_y + 1, 1, 1, tzinfo=timezone.utc) if cal_m == 12 else datetime(cal_y, cal_m + 1, 1, tzinfo=timezone.utc)
    cal_txns = await db.transactions.find({
        "user_id": user["user_id"], "status": "confirmed",
        "date": {"$gte": cal_start.isoformat(), "$lt": cal_end.isoformat()}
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
        "calendar_year_month": cal_start.strftime("%Y-%m"),
    }


@api_router.post("/auth/session")
async def create_session(request: Request, response: Response):
    body = await request.json()
    session_id = body.get("session_id")
    if not session_id:
        raise HTTPException(400, "session_id required")
    async with httpx.AsyncClient() as hclient:
        r = await hclient.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id}
        )
        if r.status_code != 200:
            raise HTTPException(401, "Invalid session")
        data = r.json()
    email = data["email"]
    name = data["name"]
    picture = data.get("picture", "")
    session_token = data["session_token"]
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user = {
            "user_id": user_id, "email": email, "name": name, "picture": picture,
            "currency": "CAD", "locale": "en-CA", "theme": "system",
            "ai_model": AI_MODEL,
            "notifications": {"email": True, "bill_reminders": True, "weekly_report": False, "anomaly_alerts": True},
            "created_at": datetime.now(timezone.utc)
        }
        await db.users.insert_one({k: v for k, v in user.items()})
        await seed_demo_data(user_id)
    else:
        user_id = user["user_id"]
        await db.users.update_one({"user_id": user_id}, {"$set": {"name": name, "picture": picture}})
        user = {**user, "name": name, "picture": picture}
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user_id, "session_token": session_token,
        "expires_at": expires_at, "created_at": datetime.now(timezone.utc)
    })
    response.set_cookie("session_token", session_token, httponly=True, secure=True, samesite="none", path="/", max_age=7*24*3600)
    safe_user = {k: v for k, v in user.items() if k not in ("created_at",)}
    return {"user": safe_user, "session_token": session_token}

@api_router.get("/auth/me")
async def get_me(user: dict = Depends(get_current_user)):
    return {k: v for k, v in user.items() if k not in ("created_at",)}

@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    session_token = request.cookies.get('session_token') or request.headers.get('Authorization', '').replace('Bearer ', '')
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    response.delete_cookie("session_token", path="/")
    return {"success": True}

# ─── TRANSACTIONS ──────────────────────────────────────────────────────────────

@api_router.get("/transactions")
async def list_transactions(
    page: int = 1, limit: int = 25,
    status: Optional[str] = None, type: Optional[str] = None,
    category: Optional[str] = None, search: Optional[str] = None,
    start_date: Optional[str] = None, end_date: Optional[str] = None,
    account_id: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    query = {"user_id": user["user_id"]}
    if status:
        query["status"] = status
    if type:
        query["type"] = type
    if category:
        query["category"] = category
    if account_id:
        query["account_id"] = account_id
    if search:
        query["$or"] = [
            {"description": {"$regex": search, "$options": "i"}},
            {"merchant": {"$regex": search, "$options": "i"}},
        ]
    if start_date or end_date:
        date_q = {}
        if start_date:
            date_q["$gte"] = start_date
        if end_date:
            date_q["$lte"] = end_date + "T23:59:59"
        query["date"] = date_q
    total = await db.transactions.count_documents(query)
    skip = (page - 1) * limit
    docs = await db.transactions.find(query, {"_id": 0}).sort("date", -1).skip(skip).limit(limit).to_list(limit)
    return {"transactions": docs, "total": total, "page": page, "pages": (total + limit - 1) // limit}

@api_router.post("/transactions")
async def create_transaction(body: TransactionCreate, user: dict = Depends(get_current_user)):
    tx_id = f"tx_{uuid.uuid4().hex[:12]}"
    category = body.category
    subcategory = body.subcategory or ""
    if not category:
        ai_resp = await call_ai(
            "You are a financial categorizer. Return only JSON like {\"category\": \"...\", \"subcategory\": \"...\"}. Categories: Food & Dining, Shopping, Transportation, Entertainment, Health & Fitness, Bills & Utilities, Income, Transfers, Travel, Education, Gifts & Donations, Personal Care, Home, Business, Other",
            f"Categorize this transaction: {body.description} (amount: {body.amount})"
        )
        try:
            parsed = json.loads(ai_resp.strip().strip("```json").strip("```").strip())
            category = parsed.get("category", "Other")
            subcategory = parsed.get("subcategory", "")
        except Exception:
            category = "Other"
    doc = {
        "transaction_id": tx_id, "user_id": user["user_id"],
        "amount": body.amount, "type": body.type, "category": category,
        "subcategory": subcategory, "description": body.description,
        "merchant": body.merchant or "", "date": body.date or datetime.now(timezone.utc).isoformat(),
        "source": "manual", "status": "confirmed", "currency": "CAD",
        "tags": body.tags, "notes": body.notes or "",
        "created_at": datetime.now(timezone.utc)
    }
    await db.transactions.insert_one(doc)
    return {k: v for k, v in doc.items() if k not in ("_id", "created_at")}

@api_router.patch("/transactions/{tx_id}")
async def update_transaction(tx_id: str, body: TransactionUpdate, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    result = await db.transactions.update_one(
        {"transaction_id": tx_id, "user_id": user["user_id"]}, {"$set": updates}
    )
    if result.matched_count == 0:
        raise HTTPException(404, "Transaction not found")
    return {"success": True}

@api_router.delete("/transactions/{tx_id}")
async def delete_transaction(tx_id: str, user: dict = Depends(get_current_user)):
    result = await db.transactions.delete_one({"transaction_id": tx_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(404, "Transaction not found")
    return {"success": True}

@api_router.post("/transactions/{tx_id}/approve")
async def approve_transaction(tx_id: str, user: dict = Depends(get_current_user)):
    await db.transactions.update_one(
        {"transaction_id": tx_id, "user_id": user["user_id"]},
        {"$set": {"status": "confirmed"}}
    )
    return {"success": True}

@api_router.post("/transactions/{tx_id}/reject")
async def reject_transaction(tx_id: str, user: dict = Depends(get_current_user)):
    await db.transactions.update_one(
        {"transaction_id": tx_id, "user_id": user["user_id"]},
        {"$set": {"status": "rejected"}}
    )
    return {"success": True}

# ─── BILLS ─────────────────────────────────────────────────────────────────────

@api_router.get("/bills")
async def list_bills(
    status: Optional[str] = None,
    limit: Optional[int] = None,
    user: dict = Depends(get_current_user)
):
    query = {"user_id": user["user_id"]}
    if status:
        query["status"] = status
    cursor = db.bills.find(query, {"_id": 0}).sort("due_date", 1)
    if limit:
        cursor = cursor.limit(limit)
    docs = await cursor.to_list(200)
    return {"bills": docs}

@api_router.post("/bills")
async def create_bill(body: BillCreate, user: dict = Depends(get_current_user)):
    bill_id = f"bill_{uuid.uuid4().hex[:12]}"
    doc = {
        "bill_id": bill_id, "user_id": user["user_id"],
        "name": body.name, "category": body.category, "amount": body.amount,
        "currency": body.currency, "due_date": body.due_date,
        "recurrence": body.recurrence, "status": "upcoming",
        "autopay": body.autopay, "notes": body.notes or "",
        "reminders": {"seven_day": body.reminder_seven_day, "three_day": body.reminder_three_day},
        "created_at": datetime.now(timezone.utc)
    }
    await db.bills.insert_one(doc)
    return {k: v for k, v in doc.items() if k not in ("_id", "created_at")}

@api_router.patch("/bills/{bill_id}")
async def update_bill(bill_id: str, body: BillUpdate, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates")
    result = await db.bills.update_one(
        {"bill_id": bill_id, "user_id": user["user_id"]}, {"$set": updates}
    )
    if result.matched_count == 0:
        raise HTTPException(404, "Bill not found")
    return {"success": True}

@api_router.delete("/bills/{bill_id}")
async def delete_bill(bill_id: str, user: dict = Depends(get_current_user)):
    result = await db.bills.delete_one({"bill_id": bill_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(404, "Bill not found")
    return {"success": True}

# ─── NET WORTH ─────────────────────────────────────────────────────────────────

@api_router.get("/networth")
async def list_networth(user: dict = Depends(get_current_user)):
    docs = await db.networth.find({"user_id": user["user_id"]}, {"_id": 0}).sort("date", -1).to_list(24)
    return {"snapshots": docs}

@api_router.post("/networth")
async def create_networth(body: NetWorthCreate, user: dict = Depends(get_current_user)):
    nw_id = f"nw_{uuid.uuid4().hex[:12]}"
    assets = {
        "bank_balances": body.bank_balances, "investments": body.investments,
        "rrsp": body.rrsp, "tfsa": body.tfsa, "real_estate": body.real_estate,
        "vehicles": body.vehicles, "crypto": body.crypto, "other": body.other_assets
    }
    liabilities = {
        "mortgage": body.mortgage, "heloc": body.heloc, "car_loans": body.car_loans,
        "student_loans": body.student_loans, "credit_cards": body.credit_cards,
        "line_of_credit": body.line_of_credit, "other": body.other_liabilities
    }
    net_worth = sum(assets.values()) - sum(liabilities.values())
    doc = {
        "networth_id": nw_id, "user_id": user["user_id"],
        "date": body.date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "currency": "CAD", "assets": assets, "liabilities": liabilities,
        "net_worth": net_worth, "created_at": datetime.now(timezone.utc)
    }
    await db.networth.insert_one(doc)
    return {k: v for k, v in doc.items() if k not in ("_id", "created_at")}

# ─── ANALYTICS ─────────────────────────────────────────────────────────────────

@api_router.get("/analytics")
async def get_analytics(user: dict = Depends(get_current_user)):
    uid = user["user_id"]
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0).isoformat()
    
    # Spending by category (this month, debits confirmed)
    cat_pipeline = [
        {"$match": {"user_id": uid, "type": "debit", "status": "confirmed", "date": {"$gte": month_start}}},
        {"$group": {"_id": "$category", "total": {"$sum": "$amount"}}},
        {"$sort": {"total": -1}}
    ]
    cat_data = await db.transactions.aggregate(cat_pipeline).to_list(20)
    spending_by_category = [{"category": d["_id"] or "Other", "amount": round(d["total"], 2)} for d in cat_data]
    
    # Income vs expense last 6 months
    monthly_pipeline = [
        {"$match": {"user_id": uid, "status": "confirmed",
                    "date": {"$gte": (now - timedelta(days=180)).isoformat()}}},
        {"$group": {
            "_id": {"year": {"$substr": ["$date", 0, 4]}, "month": {"$substr": ["$date", 5, 2]}, "type": "$type"},
            "total": {"$sum": "$amount"}
        }},
        {"$sort": {"_id.year": 1, "_id.month": 1}}
    ]
    monthly_data = await db.transactions.aggregate(monthly_pipeline).to_list(100)
    monthly_map: Dict[str, Dict] = {}
    for d in monthly_data:
        key = f"{d['_id']['year']}-{d['_id']['month']}"
        if key not in monthly_map:
            monthly_map[key] = {"month": key, "income": 0, "expense": 0}
        if d["_id"]["type"] == "credit":
            monthly_map[key]["income"] = round(d["total"], 2)
        else:
            monthly_map[key]["expense"] = round(d["total"], 2)
    monthly_summary = sorted(monthly_map.values(), key=lambda x: x["month"])
    
    # This month totals
    this_month_income = sum(x["income"] for x in monthly_summary[-1:])
    this_month_expense = sum(x["expense"] for x in monthly_summary[-1:])
    
    # Category trends last 6 months
    trend_pipeline = [
        {"$match": {"user_id": uid, "type": "debit", "status": "confirmed",
                    "date": {"$gte": (now - timedelta(days=180)).isoformat()}}},
        {"$group": {
            "_id": {"month": {"$substr": ["$date", 0, 7]}, "category": "$category"},
            "total": {"$sum": "$amount"}
        }},
        {"$sort": {"_id.month": 1}}
    ]
    trend_data = await db.transactions.aggregate(trend_pipeline).to_list(200)
    trend_map: Dict[str, Dict] = {}
    for d in trend_data:
        cat = d["_id"]["category"] or "Other"
        mo = d["_id"]["month"]
        if cat not in trend_map:
            trend_map[cat] = {}
        trend_map[cat][mo] = round(d["total"], 2)
    
    return {
        "spending_by_category": spending_by_category,
        "monthly_summary": monthly_summary,
        "category_trends": trend_map,
        "this_month": {"income": this_month_income, "expense": this_month_expense}
    }

# ─── AI ────────────────────────────────────────────────────────────────────────

@api_router.post("/ai/chat")
async def ai_chat(body: ChatMessage, user: dict = Depends(get_current_user)):
    uid = user["user_id"]
    session_key = body.session_id or f"chat_{uid}"
    # Load recent messages
    history = await db.chat_messages.find({"user_id": uid}, {"_id": 0}).sort("timestamp", -1).limit(20).to_list(20)
    history.reverse()
    ctx = "\n".join([f"{m['role'].upper()}: {m['content']}" for m in history]) if history else ""
    # Get last 30 transactions as context
    txns = await db.transactions.find({"user_id": uid, "status": "confirmed"}, {"_id": 0}).sort("date", -1).limit(30).to_list(30)
    tx_ctx = "\n".join([f"- {t['date'][:10]}: {t['description']} ({t['category']}) ${t['amount']} {t['type']}" for t in txns])
    system_msg = f"""You are FinSight, a professional Canadian personal finance assistant. 
You help users understand their spending, budgets, savings, and investments. 
Use Canadian context (CAD, TFSA, RRSP, Canadian tax rules).
Be concise, actionable, and professional.

User's recent transactions:
{tx_ctx}

Previous conversation:
{ctx}"""
    response = await call_ai(system_msg, body.message, f"chat_{uid}_{uuid.uuid4().hex[:8]}")
    if not response:
        response = "I'm having trouble processing your request right now. Please try again shortly."
    # Save messages
    await db.chat_messages.insert_many([
        {"user_id": uid, "role": "user", "content": body.message, "timestamp": datetime.now(timezone.utc)},
        {"user_id": uid, "role": "assistant", "content": response, "timestamp": datetime.now(timezone.utc)}
    ])
    return {"response": response, "session_id": session_key}

@api_router.get("/ai/chat/history")
async def get_chat_history(user: dict = Depends(get_current_user)):
    messages = await db.chat_messages.find({"user_id": user["user_id"]}, {"_id": 0}).sort("timestamp", 1).to_list(100)
    return {"messages": messages}

@api_router.delete("/ai/chat/history")
async def clear_chat_history(user: dict = Depends(get_current_user)):
    await db.chat_messages.delete_many({"user_id": user["user_id"]})
    return {"success": True}

@api_router.post("/ai/insights")
async def get_ai_insights(user: dict = Depends(get_current_user)):
    uid = user["user_id"]
    txns = await db.transactions.find({"user_id": uid, "status": "confirmed"}, {"_id": 0}).sort("date", -1).limit(30).to_list(30)
    if not txns:
        return {"insights": [
            {"type": "tip", "title": "Welcome to FinSight!", "body": "Add your first transactions to get personalized AI insights about your finances."},
            {"type": "achievement", "title": "Account Created", "body": "Your FinSight account is set up. Start tracking your expenses to unlock insights."},
            {"type": "tip", "title": "Set Up Budgets", "body": "Navigate to Budgets to set monthly spending limits and track your progress."}
        ]}
    tx_summary = "\n".join([f"- {t['date'][:10]}: {t['description']} ({t['category']}) ${t['amount']} {t['type']}" for t in txns])
    prompt = f"Analyze these recent Canadian transactions and return EXACTLY 3 insights as a JSON array. Each object must have: type (warning/tip/achievement), title (short), body (2-3 sentences, actionable).\n\nTransactions:\n{tx_summary}"
    system = "You are a Canadian financial advisor AI. Return ONLY valid JSON array of 3 objects with fields: type, title, body."
    response = await call_ai(system, prompt)
    try:
        clean = response.strip().strip("```json").strip("```").strip()
        insights = json.loads(clean)
        if isinstance(insights, list):
            return {"insights": insights[:3]}
    except Exception:
        pass
    return {"insights": [
        {"type": "tip", "title": "Track Your Spending", "body": "You have recent transactions to review. Categorizing them helps identify spending patterns."},
        {"type": "warning", "title": "Review Pending Items", "body": "Check your pending transactions to ensure accuracy in your financial records."},
        {"type": "achievement", "title": "Staying Active", "body": "Great job tracking your finances! Consistent monitoring leads to better financial decisions."}
    ]}

# ─── BUDGETS ───────────────────────────────────────────────────────────────────

@api_router.get("/budgets")
async def list_budgets(user: dict = Depends(get_current_user)):
    docs = await db.budgets.find({"user_id": user["user_id"]}, {"_id": 0}).sort("category", 1).to_list(50)
    return {"budgets": docs}

@api_router.post("/budgets")
async def create_budget(body: BudgetCreate, user: dict = Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    budget_id = f"budget_{uuid.uuid4().hex[:12]}"
    # Calc current spend this month
    month_start = now.replace(day=1, hour=0, minute=0, second=0).isoformat()
    agg = await db.transactions.aggregate([
        {"$match": {"user_id": user["user_id"], "category": body.category, "type": "debit", "status": "confirmed", "date": {"$gte": month_start}}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}}
    ]).to_list(1)
    current_spend = agg[0]["total"] if agg else 0.0
    doc = {
        "budget_id": budget_id, "user_id": user["user_id"], "category": body.category,
        "monthly_limit": body.monthly_limit, "current_spend": round(current_spend, 2),
        "period": {"month": now.month, "year": now.year},
        "alert_at": body.alert_at, "currency": body.currency,
        "created_at": datetime.now(timezone.utc)
    }
    await db.budgets.insert_one(doc)
    return {k: v for k, v in doc.items() if k not in ("_id", "created_at")}

@api_router.patch("/budgets/{budget_id}")
async def update_budget(budget_id: str, body: dict, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.items() if k in ("monthly_limit", "alert_at")}
    if not updates:
        raise HTTPException(400, "No updates")
    await db.budgets.update_one({"budget_id": budget_id, "user_id": user["user_id"]}, {"$set": updates})
    return {"success": True}

@api_router.delete("/budgets/{budget_id}")
async def delete_budget(budget_id: str, user: dict = Depends(get_current_user)):
    await db.budgets.delete_one({"budget_id": budget_id, "user_id": user["user_id"]})
    return {"success": True}

# ─── GOALS ─────────────────────────────────────────────────────────────────────

@api_router.get("/goals")
async def list_goals(user: dict = Depends(get_current_user)):
    docs = await db.goals.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return {"goals": docs}

@api_router.post("/goals")
async def create_goal(body: GoalCreate, user: dict = Depends(get_current_user)):
    goal_id = f"goal_{uuid.uuid4().hex[:12]}"
    remaining = max(0, body.target_amount - body.current_amount)
    months = max(1, int(remaining / body.monthly_contribution)) if body.monthly_contribution > 0 else 999
    projected_date = (datetime.now(timezone.utc) + timedelta(days=30 * months)).strftime("%Y-%m-%d")
    # AI forecast
    advice = "Stay consistent with your monthly contributions to reach your goal."
    if EMERGENT_LLM_KEY:
        ai_resp = await call_ai(
            "You are a Canadian financial planner. Give brief, actionable savings advice in 2 sentences.",
            f"Goal: {body.name}. Target: ${body.target_amount} CAD. Current: ${body.current_amount}. Monthly contribution: ${body.monthly_contribution}. Projected completion: {projected_date}."
        )
        if ai_resp:
            advice = ai_resp
    doc = {
        "goal_id": goal_id, "user_id": user["user_id"], "name": body.name,
        "description": body.description or "", "target_amount": body.target_amount,
        "current_amount": body.current_amount, "monthly_contribution": body.monthly_contribution,
        "deadline": body.deadline, "category": body.category, "currency": "CAD",
        "status": "active",
        "ai_projection": {"months_to_goal": months, "projected_date": projected_date, "advice": advice, "last_calculated": datetime.now(timezone.utc).isoformat()},
        "created_at": datetime.now(timezone.utc)
    }
    await db.goals.insert_one(doc)
    return {k: v for k, v in doc.items() if k not in ("_id", "created_at")}

@api_router.patch("/goals/{goal_id}")
async def update_goal(goal_id: str, body: dict, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.items() if k in ("current_amount", "monthly_contribution", "status", "name")}
    if "current_amount" in updates or "monthly_contribution" in updates:
        goal = await db.goals.find_one({"goal_id": goal_id, "user_id": user["user_id"]}, {"_id": 0})
        if goal:
            cur = updates.get("current_amount", goal["current_amount"])
            contrib = updates.get("monthly_contribution", goal["monthly_contribution"])
            remaining = max(0, goal["target_amount"] - cur)
            months = max(1, int(remaining / contrib)) if contrib > 0 else 999
            projected = (datetime.now(timezone.utc) + timedelta(days=30 * months)).strftime("%Y-%m-%d")
            updates["ai_projection"] = {**goal.get("ai_projection", {}), "months_to_goal": months, "projected_date": projected}
    await db.goals.update_one({"goal_id": goal_id, "user_id": user["user_id"]}, {"$set": updates})
    return {"success": True}

@api_router.delete("/goals/{goal_id}")
async def delete_goal(goal_id: str, user: dict = Depends(get_current_user)):
    await db.goals.delete_one({"goal_id": goal_id, "user_id": user["user_id"]})
    return {"success": True}

# ─── PORTFOLIO ─────────────────────────────────────────────────────────────────

@api_router.get("/portfolio")
async def list_portfolio(user: dict = Depends(get_current_user)):
    docs = await db.portfolio.find({"user_id": user["user_id"]}, {"_id": 0}).sort("market_value", -1).to_list(100)
    total_value = sum(d.get("market_value", 0) for d in docs)
    total_gain_loss = sum(d.get("gain_loss", 0) for d in docs)
    return {"holdings": docs, "total_value": round(total_value, 2), "total_gain_loss": round(total_gain_loss, 2)}

@api_router.post("/portfolio")
async def create_holding(body: PortfolioCreate, user: dict = Depends(get_current_user)):
    holding_id = f"holding_{uuid.uuid4().hex[:12]}"
    market_value = body.quantity * body.current_price
    cost_basis = body.quantity * body.avg_cost
    gain_loss = market_value - cost_basis
    gain_loss_pct = (gain_loss / cost_basis * 100) if cost_basis > 0 else 0
    doc = {
        "holding_id": holding_id, "user_id": user["user_id"], "symbol": body.symbol,
        "name": body.name, "quantity": body.quantity, "avg_cost": body.avg_cost,
        "current_price": body.current_price, "market_value": round(market_value, 2),
        "gain_loss": round(gain_loss, 2), "gain_loss_percent": round(gain_loss_pct, 2),
        "currency": "CAD", "asset_type": body.asset_type,
        "exchange": body.exchange or "", "sector": body.sector or "",
        "last_updated": datetime.now(timezone.utc).isoformat(),
        "created_at": datetime.now(timezone.utc)
    }
    await db.portfolio.insert_one(doc)
    return {k: v for k, v in doc.items() if k not in ("_id", "created_at")}

@api_router.patch("/portfolio/{holding_id}")
async def update_holding(holding_id: str, body: PortfolioUpdate, user: dict = Depends(get_current_user)):
    holding = await db.portfolio.find_one({"holding_id": holding_id, "user_id": user["user_id"]}, {"_id": 0})
    if not holding:
        raise HTTPException(404, "Holding not found")
    updates = {k: v for k, v in body.dict().items() if v is not None}
    qty = updates.get("quantity", holding["quantity"])
    avg = updates.get("avg_cost", holding["avg_cost"])
    price = updates.get("current_price", holding["current_price"])
    market_value = qty * price
    cost_basis = qty * avg
    gain_loss = market_value - cost_basis
    updates.update({
        "market_value": round(market_value, 2), "gain_loss": round(gain_loss, 2),
        "gain_loss_percent": round((gain_loss / cost_basis * 100) if cost_basis > 0 else 0, 2),
        "last_updated": datetime.now(timezone.utc).isoformat()
    })
    await db.portfolio.update_one({"holding_id": holding_id, "user_id": user["user_id"]}, {"$set": updates})
    return {"success": True}

@api_router.delete("/portfolio/{holding_id}")
async def delete_holding(holding_id: str, user: dict = Depends(get_current_user)):
    await db.portfolio.delete_one({"holding_id": holding_id, "user_id": user["user_id"]})
    return {"success": True}

# ─── USER PREFERENCES ──────────────────────────────────────────────────────────

@api_router.patch("/user/preferences")
async def update_preferences(body: UserPreferences, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates")
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    return {"success": True}

# ─── SEED ──────────────────────────────────────────────────────────────────────

@api_router.post("/seed")
async def seed_data(user: dict = Depends(get_current_user)):
    uid = user["user_id"]
    # Check if already seeded
    count = await db.transactions.count_documents({"user_id": uid})
    if count > 0:
        return {"message": "Data already exists", "count": count}
    await seed_demo_data(uid)
    return {"message": "Demo data seeded successfully"}

# ─── STARTUP ───────────────────────────────────────────────────────────────────

app.include_router(api_router)

@app.on_event("startup")
async def startup():
    await db.user_sessions.create_index("session_token")
    await db.users.create_index("email")
    await db.transactions.create_index([("user_id", 1), ("date", -1)])
    await db.bills.create_index([("user_id", 1), ("due_date", 1)])
    await db.chat_messages.create_index([("user_id", 1), ("timestamp", 1)])
    asyncio.create_task(weekly_digest_scheduler())
    logger.info("FinSight backend started")

@app.on_event("shutdown")
async def shutdown():
    client.close()
