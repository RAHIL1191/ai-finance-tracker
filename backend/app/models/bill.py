from pydantic import BaseModel
from typing import Optional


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
