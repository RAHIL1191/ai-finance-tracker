import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / ".env")


class Settings:
    MONGO_URL: str = os.environ["MONGO_URL"]
    DB_NAME: str = os.environ.get("DB_NAME", "finance_tracker")

    EMERGENT_LLM_KEY: str = os.environ.get("EMERGENT_LLM_KEY", "")
    AI_MODEL: str = os.environ.get("AI_MODEL", "claude-sonnet-4-5")
    AI_PROVIDER: str = os.environ.get("AI_PROVIDER", "anthropic")

    RESEND_API_KEY: str = os.environ.get("RESEND_API_KEY", "")
    SENDER_EMAIL: str = os.environ.get("SENDER_EMAIL", "noreply@example.com")

    ALLOWED_ORIGINS: list = os.environ.get(
        "ALLOWED_ORIGINS",
        "http://localhost:8081,http://localhost:19006,exp://localhost:8081",
    ).split(",")

    GMAIL_CLIENT_ID: str = os.environ.get("GMAIL_CLIENT_ID", "")
    GMAIL_CLIENT_SECRET: str = os.environ.get("GMAIL_CLIENT_SECRET", "")
    GMAIL_REDIRECT_URI: str = os.environ.get(
        "GMAIL_REDIRECT_URI", "http://localhost:8000/api/email/callback/gmail"
    )

    ENCRYPTION_KEY: str = os.environ.get("ENCRYPTION_KEY", "")
    POSTMARK_WEBHOOK_TOKEN: str = os.environ.get("POSTMARK_WEBHOOK_TOKEN", "")


settings = Settings()
