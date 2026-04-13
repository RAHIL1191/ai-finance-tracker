"""
FinSight Backend API Tests
Tests all major API endpoints with valid session token
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', 'https://cashflow-preview-5.preview.emergentagent.com')
SESSION_TOKEN = "test_session_t1_1775968692440"

HEADERS = {"Authorization": f"Bearer {SESSION_TOKEN}"}


@pytest.fixture(scope="module")
def api():
    session = requests.Session()
    session.headers.update({"Authorization": f"Bearer {SESSION_TOKEN}", "Content-Type": "application/json"})
    return session


# Auth Tests
class TestAuth:
    """Auth endpoint tests"""

    def test_auth_me_unauthenticated(self):
        r = requests.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 401

    def test_auth_me_authenticated(self, api):
        r = api.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 200
        data = r.json()
        assert "user_id" in data
        assert "email" in data


# Seed data
class TestSeed:
    """Seed data"""

    def test_seed_data(self, api):
        r = api.post(f"{BASE_URL}/api/seed")
        assert r.status_code == 200


# Transactions
class TestTransactions:
    """Transactions CRUD tests"""

    def test_list_transactions(self, api):
        r = api.get(f"{BASE_URL}/api/transactions")
        assert r.status_code == 200
        data = r.json()
        assert "transactions" in data
        assert "total" in data

    def test_create_transaction(self, api):
        payload = {
            "amount": 25.50,
            "type": "debit",
            "category": "Food & Dining",
            "description": "TEST_Coffee Shop",
            "merchant": "TEST_Cafe"
        }
        r = api.post(f"{BASE_URL}/api/transactions", json=payload)
        assert r.status_code == 200
        data = r.json()
        assert data["description"] == "TEST_Coffee Shop"
        assert "transaction_id" in data
        # Store for cleanup
        TestTransactions.tx_id = data["transaction_id"]

    def test_list_transactions_has_data(self, api):
        r = api.get(f"{BASE_URL}/api/transactions")
        data = r.json()
        assert data["total"] > 0

    def test_delete_transaction(self, api):
        if hasattr(TestTransactions, 'tx_id'):
            r = api.delete(f"{BASE_URL}/api/transactions/{TestTransactions.tx_id}")
            assert r.status_code == 200


# Bills
class TestBills:
    """Bills endpoint tests"""

    def test_list_bills(self, api):
        r = api.get(f"{BASE_URL}/api/bills")
        assert r.status_code == 200
        data = r.json()
        assert "bills" in data

    def test_create_bill(self, api):
        payload = {
            "name": "TEST_Internet Bill",
            "category": "Bills & Utilities",
            "amount": 79.99,
            "due_date": "2026-02-15",
            "recurrence": "monthly"
        }
        r = api.post(f"{BASE_URL}/api/bills", json=payload)
        assert r.status_code == 200
        data = r.json()
        assert "bill_id" in data
        TestBills.bill_id = data["bill_id"]

    def test_delete_bill(self, api):
        if hasattr(TestBills, 'bill_id'):
            r = api.delete(f"{BASE_URL}/api/bills/{TestBills.bill_id}")
            assert r.status_code == 200


# Analytics
class TestAnalytics:
    """Analytics endpoint tests"""

    def test_get_analytics(self, api):
        r = api.get(f"{BASE_URL}/api/analytics")
        assert r.status_code == 200
        data = r.json()
        assert "spending_by_category" in data
        assert "monthly_summary" in data


# AI Insights
class TestAI:
    """AI insights tests"""

    def test_ai_insights(self, api):
        r = api.post(f"{BASE_URL}/api/ai/insights")
        assert r.status_code == 200
        data = r.json()
        assert "insights" in data
        assert len(data["insights"]) == 3

    def test_ai_chat(self, api):
        r = api.post(f"{BASE_URL}/api/ai/chat", json={"message": "What is my total spending this month?"})
        assert r.status_code == 200
        data = r.json()
        assert "response" in data
        assert len(data["response"]) > 0


# Budgets
class TestBudgets:
    """Budgets tests"""

    def test_list_budgets(self, api):
        r = api.get(f"{BASE_URL}/api/budgets")
        assert r.status_code == 200
        data = r.json()
        assert "budgets" in data


# Goals
class TestGoals:
    """Goals tests"""

    def test_list_goals(self, api):
        r = api.get(f"{BASE_URL}/api/goals")
        assert r.status_code == 200
        data = r.json()
        assert "goals" in data


# Portfolio
class TestPortfolio:
    """Portfolio tests"""

    def test_list_portfolio(self, api):
        r = api.get(f"{BASE_URL}/api/portfolio")
        assert r.status_code == 200
        data = r.json()
        assert "holdings" in data
        assert "total_value" in data


# Net Worth
class TestNetWorth:
    """Net worth tests"""

    def test_list_networth(self, api):
        r = api.get(f"{BASE_URL}/api/networth")
        assert r.status_code == 200
        data = r.json()
        assert "snapshots" in data
        assert len(data["snapshots"]) > 0
