from pydantic import BaseModel
from typing import Optional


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
