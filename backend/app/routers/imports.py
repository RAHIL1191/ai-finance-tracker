import uuid
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
import pandas as pd
import io
from app.database import get_db
from app.middleware.auth import get_current_user
from app.services.ai_helper import ai_categorize

router = APIRouter()
logger = logging.getLogger(__name__)

KNOWN_COLUMN_MAPS = {
    # TD Bank
    frozenset(["Date", "Description", "Debit", "Credit", "Balance"]): {
        "date": "Date", "description": "Description",
        "debit": "Debit", "credit": "Credit",
    },
    # RBC
    frozenset(["Transaction Date", "Description 1", "Description 2", "CAD$", "USD$"]): {
        "date": "Transaction Date", "description": "Description 1",
        "amount": "CAD$",
    },
    # Scotiabank
    frozenset(["Date", "Description", "Amount"]): {
        "date": "Date", "description": "Description", "amount": "Amount",
    },
    # Generic fallback
    frozenset(["date", "description", "amount"]): {
        "date": "date", "description": "description", "amount": "amount",
    },
}


def detect_column_map(columns):
    col_set = frozenset(c.strip() for c in columns)
    for known, mapping in KNOWN_COLUMN_MAPS.items():
        if known.issubset(col_set):
            return mapping
    # Fuzzy match: look for date/amount/description-like columns
    mapping = {}
    for col in columns:
        lower = col.lower().strip()
        if "date" in lower and "date" not in mapping:
            mapping["date"] = col
        elif ("desc" in lower or "merchant" in lower or "narration" in lower) and "description" not in mapping:
            mapping["description"] = col
        elif "debit" in lower:
            mapping["debit"] = col
        elif "credit" in lower:
            mapping["credit"] = col
        elif "amount" in lower and "amount" not in mapping:
            mapping["amount"] = col
    return mapping if "date" in mapping and "description" in mapping else None


@router.post("/import/csv")
async def import_csv(
    file: UploadFile = File(...),
    account_id: str = "",
    user: dict = Depends(get_current_user),
):
    if not file.filename.endswith(".csv"):
        raise HTTPException(400, "Only CSV files are supported")

    contents = await file.read()
    try:
        df = pd.read_csv(io.StringIO(contents.decode("utf-8-sig")))
    except Exception as e:
        raise HTTPException(400, f"Could not parse CSV: {e}")

    col_map = detect_column_map(df.columns.tolist())
    if not col_map:
        raise HTTPException(
            400, f"Unrecognized CSV format. Columns found: {df.columns.tolist()}")

    db = get_db()
    imported = 0
    skipped = 0
    errors = 0

    for _, row in df.iterrows():
        try:
            date_raw = str(row.get(col_map.get("date", ""), "")).strip()
            description = str(
                row.get(col_map.get("description", ""), "")).strip()
            if not date_raw or not description or description.lower() in ("nan", ""):
                continue

            # Determine amount and type
            if "debit" in col_map and "credit" in col_map:
                debit = pd.to_numeric(str(row.get(col_map["debit"], "")).replace(
                    ",", ""), errors="coerce") or 0
                credit = pd.to_numeric(str(row.get(col_map["credit"], "")).replace(
                    ",", ""), errors="coerce") or 0
                if debit > 0:
                    amount, tx_type = float(debit), "debit"
                elif credit > 0:
                    amount, tx_type = float(credit), "credit"
                else:
                    continue
            else:
                raw_amount = pd.to_numeric(
                    str(row.get(col_map.get("amount", ""), "")).replace(",", ""), errors="coerce")
                if pd.isna(raw_amount):
                    continue
                amount = abs(float(raw_amount))
                tx_type = "debit" if float(raw_amount) < 0 else "credit"

            # Parse date
            try:
                parsed_date = pd.to_datetime(date_raw).strftime("%Y-%m-%d")
            except Exception:
                parsed_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")

            # Deduplication: same user + date + amount + description
            exists = await db.transactions.find_one({
                "user_id": user["user_id"],
                "date": {"$regex": f"^{parsed_date}"},
                "amount": amount,
                "description": description,
            })
            if exists:
                skipped += 1
                continue

            # AI categorization
            cat_result = await ai_categorize(description, amount)

            tx = {
                "transaction_id": f"tx_{uuid.uuid4().hex[:12]}",
                "user_id": user["user_id"],
                "amount": amount,
                "type": tx_type,
                "category": cat_result.get("category", "Other"),
                "subcategory": cat_result.get("subcategory", ""),
                "description": description,
                "merchant": description,
                "date": parsed_date + "T12:00:00+00:00",
                "notes": "Imported from CSV",
                "tags": ["csv-import"],
                "account_id": account_id,
                "status": "confirmed",
                "source": "csv",
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            await db.transactions.insert_one(tx)
            imported += 1

        except Exception as e:
            logger.error(f"CSV row error: {e}")
            errors += 1

    return {
        "success": True,
        "imported": imported,
        "skipped_duplicates": skipped,
        "errors": errors,
        "total_rows": len(df),
    }
