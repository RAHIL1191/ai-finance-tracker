"""
Tests for:
- /api/auth/session - POST with session_id
- /api/auth/me - GET with Bearer token
- /api/email/digest - POST with Bearer token
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', 'https://cashflow-preview-5.preview.emergentagent.com')
SESSION_TOKEN = 'test_session_finsight_001'
AUTH_HEADERS = {"Authorization": f"Bearer {SESSION_TOKEN}"}


class TestAuthMe:
    """Test /api/auth/me with Bearer token (no cookie needed)"""

    def test_auth_me_with_bearer_token(self):
        """GET /api/auth/me with Bearer token returns user"""
        r = requests.get(f"{BASE_URL}/api/auth/me", headers=AUTH_HEADERS)
        print(f"GET /api/auth/me status: {r.status_code}, body: {r.text[:200]}")
        assert r.status_code == 200
        data = r.json()
        assert "user_id" in data
        assert "email" in data
        assert data["email"] == "testuser@finsight.test"
        print(f"PASS: /api/auth/me returned user: {data['email']}")

    def test_auth_me_without_token_returns_401(self):
        """GET /api/auth/me without token returns 401"""
        r = requests.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 401
        print("PASS: /api/auth/me without token returns 401")

    def test_auth_me_with_invalid_token_returns_401(self):
        """GET /api/auth/me with invalid token returns 401"""
        r = requests.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": "Bearer invalid_token_xyz"})
        assert r.status_code == 401
        print("PASS: /api/auth/me with invalid token returns 401")


class TestEmailDigest:
    """Test /api/email/digest endpoint"""

    def test_email_digest_requires_auth(self):
        """POST /api/email/digest without token returns 401"""
        r = requests.post(f"{BASE_URL}/api/email/digest")
        print(f"POST /api/email/digest (no auth) status: {r.status_code}")
        assert r.status_code == 401
        print("PASS: /api/email/digest requires authentication")

    def test_email_digest_sends_with_valid_auth(self):
        """POST /api/email/digest with Bearer token sends email via Resend"""
        r = requests.post(f"{BASE_URL}/api/email/digest", headers=AUTH_HEADERS)
        print(f"POST /api/email/digest status: {r.status_code}, body: {r.text[:300]}")
        assert r.status_code == 200
        data = r.json()
        assert data.get("success") is True
        assert "email" in data.get("message", "")
        print(f"PASS: /api/email/digest sent successfully: {data['message']}")
