import re
import hashlib
import logging
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)


@dataclass
class ParseResult:
    amount: float
    currency: str
    merchant: str
    date: str
    account_last4: str
    tx_type: str
    raw_text: str
    confidence: float
    parsed_by: str
    description: str


BANK_SENDER_MAP = {
    "td.com": "td", "tdbank.com": "td",
    "rbc.com": "rbc", "royalbank.com": "rbc",
    "bmo.com": "bmo",
    "scotiabank.com": "scotiabank",
    "cibc.com": "cibc",
    "tangerine.ca": "tangerine",
    "national.ca": "nbc",
    "americanexpress.com": "amex",
    "chase.com": "chase",
    "eqbank.ca": "eqbank",
}

TD_PATTERNS = [
    re.compile(
        r"purchase of \$(?P<amount>[\d,]+\.\d{2})"
        r".*?ending in (?P<last4>\d{4})"
        r".*?at (?P<merchant>.+?) on (?P<date>[A-Za-z]+ \d{1,2},? \d{4})",
        re.IGNORECASE | re.DOTALL,
    ),
]
RBC_PATTERNS = [
    re.compile(
        r"transaction of \$(?P<amount>[\d,]+\.\d{2})"
        r".*?account ending in (?P<last4>\d{4})"
        r".*?at (?P<merchant>.+?)[\.\n]",
        re.IGNORECASE | re.DOTALL,
    ),
]
BMO_PATTERNS = [
    re.compile(
        r"\$(?P<amount>[\d,]+\.\d{2}) (?:was spent|purchase|transaction)"
        r".*?(?:at|from) (?P<merchant>[A-Z0-9 &'\-\.]+)",
        re.IGNORECASE | re.DOTALL,
    ),
]
SCOTIABANK_PATTERNS = [
    re.compile(
        r"(?:purchase|transaction|charge) of \$(?P<amount>[\d,]+\.\d{2})"
        r".*?(?:at|to) (?P<merchant>.+?)"
        r".*?(?:card|account) (?:ending in |\.\.\.|\*)(?P<last4>\d{4})",
        re.IGNORECASE | re.DOTALL,
    ),
]
CIBC_PATTERNS = [
    re.compile(
        r"\$(?P<amount>[\d,]+\.\d{2}) (?:purchase|transaction)"
        r".*?(?:at|from) (?P<merchant>[A-Z0-9 &'\-\.]+)"
        r".*?card ending (?P<last4>\d{4})",
        re.IGNORECASE | re.DOTALL,
    ),
]
AMEX_PATTERNS = [
    re.compile(
        r"(?:charge|purchase|transaction) of \$(?P<amount>[\d,]+\.\d{2})"
        r".*?(?:at|from) (?P<merchant>.+?) (?:on|was)",
        re.IGNORECASE | re.DOTALL,
    ),
]
GENERIC_PATTERNS = [
    re.compile(
        r"\$(?P<amount>[\d,]+\.\d{2})"
        r".*?(?:at|from|to|merchant[:\s]+) (?P<merchant>[A-Z0-9][A-Z0-9 &'\-\.]{2,40})",
        re.IGNORECASE | re.DOTALL,
    ),
]

BANK_PATTERNS = {
    "td": TD_PATTERNS, "rbc": RBC_PATTERNS, "bmo": BMO_PATTERNS,
    "scotiabank": SCOTIABANK_PATTERNS, "cibc": CIBC_PATTERNS, "amex": AMEX_PATTERNS,
}

DATE_RE = re.compile(
    r"(?P<date>(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}"
    r"|\d{4}-\d{2}-\d{2})",
    re.IGNORECASE,
)
LAST4_RE = re.compile(
    r"(?:ending|ending in|last 4|\.\.\.|\*)(?:\s*)(?P<last4>\d{4})", re.IGNORECASE
)
CREDIT_KEYWORDS = ["refund", "credit", "deposit",
                   "payment received", "payroll", "salary", "direct deposit"]


def _html_to_text(html: str) -> str:
    try:
        return BeautifulSoup(html, "lxml").get_text(separator=" ", strip=True)
    except Exception:
        return html


def _parse_amount(raw: str) -> float:
    return float(raw.replace(",", ""))


def _parse_date(raw: str) -> str:
    for fmt in ("%B %d, %Y", "%B %d %Y", "%b %d, %Y", "%b %d %Y", "%b. %d, %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(raw.strip(), fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _detect_type(text: str) -> str:
    lower = text.lower()
    return "credit" if any(kw in lower for kw in CREDIT_KEYWORDS) else "debit"


def _identify_bank(sender: str) -> str:
    domain = sender.lower().split("@")[-1].strip(">").strip()
    for key, bank in BANK_SENDER_MAP.items():
        if key in domain:
            return bank
    return "unknown"


def generate_email_id(message_id: str, sender: str, subject: str) -> str:
    return hashlib.sha256(f"{message_id}:{sender}:{subject}".encode()).hexdigest()[:32]


def _try_patterns(patterns, text: str, bank_name: str) -> Optional[ParseResult]:
    for pattern in patterns:
        m = pattern.search(text)
        if not m:
            continue
        groups = m.groupdict()
        amount_raw = groups.get("amount")
        merchant_raw = (groups.get("merchant") or "").strip()
        if not amount_raw or not merchant_raw:
            continue
        last4 = groups.get("last4", "")
        date_raw = groups.get("date", "")
        if not date_raw:
            dm = DATE_RE.search(text)
            date_raw = dm.group("date") if dm else ""
        if not last4:
            lm = LAST4_RE.search(text)
            last4 = lm.group("last4") if lm else ""
        return ParseResult(
            amount=_parse_amount(amount_raw),
            currency="CAD",
            merchant=merchant_raw[:60],
            date=_parse_date(date_raw) if date_raw else datetime.now(
                timezone.utc).strftime("%Y-%m-%d"),
            account_last4=last4,
            tx_type=_detect_type(text),
            raw_text=text[:500],
            confidence=0.90,
            parsed_by=f"regex_{bank_name}",
            description=merchant_raw[:60],
        )
    return None


async def parse_email(sender: str, subject: str, body_text: str, body_html: str) -> Optional[ParseResult]:
    text = body_text or _html_to_text(body_html or "")
    if not text.strip():
        return None
    bank = _identify_bank(sender)
    if bank in BANK_PATTERNS:
        result = _try_patterns(BANK_PATTERNS[bank], text, bank)
        if result:
            return result
    result = _try_patterns(GENERIC_PATTERNS, text, "generic")
    if result:
        result.confidence = 0.60
        result.parsed_by = "regex_generic"
        return result
    return await _llm_parse(text)


async def _llm_parse(text: str) -> Optional[ParseResult]:
    from app.services.ai_helper import call_ai
    import json
    prompt = f"""Extract transaction details from this bank email.
Return ONLY valid JSON or null if no transaction found.
Format: {{"amount": 45.20, "currency": "CAD", "merchant": "Tim Hortons", 
"date": "2026-04-12", "account_last4": "1234", "tx_type": "debit", "description": "Tim Hortons purchase"}}

Email:
{text[:1500]}"""
    resp = await call_ai("You are a financial data extractor. Return only valid JSON or null.", prompt)
    if not resp or resp.strip().lower() in ("null", "none", ""):
        return None
    try:
        data = json.loads(resp.strip().lstrip(
            "```json").lstrip("```").rstrip("```").strip())
        if not data or "amount" not in data:
            return None
        return ParseResult(
            amount=float(data["amount"]),
            currency=data.get("currency", "CAD"),
            merchant=str(data.get("merchant", "Unknown"))[:60],
            date=str(data.get("date", datetime.now(
                timezone.utc).strftime("%Y-%m-%d"))),
            account_last4=str(data.get("account_last4", "")),
            tx_type=str(data.get("tx_type", "debit")),
            raw_text=text[:500],
            confidence=0.75,
            parsed_by="llm",
            description=str(data.get("description", data.get(
                "merchant", "Bank transaction"))),
        )
    except Exception as e:
        logger.error(f"LLM parse failed: {e}")
        return None
