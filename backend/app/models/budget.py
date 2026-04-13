from pydantic import BaseModel
from typing import Optional


class BudgetCreate(BaseModel):
    category: str
    monthly_limit: float
    currency: str = "CAD"
    alert_at: int = 80


class BudgetUpdate(BaseModel):
    monthly_limit: Optional[float] = None
    alert_at: Optional[int] = None
