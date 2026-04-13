from urllib.parse import quote_plus, urlparse, urlunparse
from motor.motor_asyncio import AsyncIOMotorClient
from app.config import settings
import logging

logger = logging.getLogger(__name__)

_client: AsyncIOMotorClient = None
db = None


def _safe_mongo_url(url: str) -> str:
    """Auto URL-encode username and password in a MongoDB connection string."""
    if not url:
        return url
    try:
        parsed = urlparse(url)
        # Only encode if there are credentials present
        if parsed.username and parsed.password:
            safe_user = quote_plus(parsed.username)
            safe_pass = quote_plus(parsed.password)
            # Rebuild netloc with encoded credentials
            host = parsed.hostname
            port = f":{parsed.port}" if parsed.port else ""
            netloc = f"{safe_user}:{safe_pass}@{host}{port}"
            fixed = urlunparse((
                parsed.scheme, netloc, parsed.path,
                parsed.params, parsed.query, parsed.fragment
            ))
            return fixed
    except Exception as e:
        logger.warning(f"Could not parse MONGO_URL for encoding: {e}")
    return url


async def init_db():
    global _client, db
    safe_url = _safe_mongo_url(settings.MONGO_URL)
    _client = AsyncIOMotorClient(safe_url)
    db = _client[settings.DB_NAME]

    # Verify connection
    await _client.admin.command("ping")
    logger.info(f"MongoDB connected to '{settings.DB_NAME}' ✓")

    # Indexes for performance
    await db.transactions.create_index([("user_id", 1), ("date", -1)])
    await db.transactions.create_index([("user_id", 1), ("status", 1)])
    await db.transactions.create_index([("user_id", 1), ("category", 1)])
    await db.transactions.create_index([("email_id", 1)], unique=True, sparse=True)
    await db.bills.create_index([("user_id", 1), ("due_date", 1)])
    await db.budgets.create_index([("user_id", 1), ("category", 1)])
    await db.user_sessions.create_index([("session_token", 1)], unique=True)
    await db.user_sessions.create_index(
        [("expires_at", 1)], expireAfterSeconds=0
    )
    await db.email_raw.create_index([("email_id", 1)], unique=True)
    await db.email_connections.create_index([("user_id", 1), ("provider", 1)])


def get_db():
    return db
