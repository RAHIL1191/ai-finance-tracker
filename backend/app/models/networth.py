from pydantic import BaseModel


class NetWorthCreate(BaseModel):
    date: str | None = None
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
