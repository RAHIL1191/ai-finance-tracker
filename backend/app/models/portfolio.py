from pydantic import BaseModel
from typing import Optional


class PortfolioCreate(BaseModel):
    symbol: str
    name: str
    quantity: float
    avg_cost: float
    current_price: float
    asset_type: str = "stock"
    currency: str = "CAD"


class PortfolioUpdate(BaseModel):
    quantity: Optional[float] = None
    avg_cost: Optional[float] = None
    current_price: Optional[float] = None
    name: Optional[str] = None
