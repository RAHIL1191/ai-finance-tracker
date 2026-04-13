from pydantic import BaseModel
from typing import Optional, List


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


class TransactionUpdate(BaseModel):
    amount: Optional[float] = None
    type: Optional[str] = None
    category: Optional[str] = None
    subcategory: Optional[str] = None
    description: Optional[str] = None
    merchant: Optional[str] = None
    date: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = None
    tags: Optional[List[str]] = None
