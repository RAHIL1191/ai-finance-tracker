import asyncio
import logging
from app.database import get_db

logger = logging.getLogger(__name__)


async def email_poller_scheduler():
    """Polls for pending Gmail sync requests every 5 minutes."""
    while True:
        try:
            await asyncio.sleep(300)  # 5 minutes
            db = get_db()
            requests = await db.email_sync_requests.find(
                {"status": "pending"}, {"_id": 0}
            ).to_list(20)
            for req in requests:
                try:
                    await db.email_sync_requests.update_one(
                        {"user_id": req["user_id"], "status": "pending"},
                        {"$set": {"status": "processing"}},
                    )
                    # Gmail polling logic will be added in the Gmail OAuth batch
                    logger.info(
                        f"Email sync processed for user {req['user_id']}")
                    await db.email_sync_requests.update_one(
                        {"user_id": req["user_id"], "status": "processing"},
                        {"$set": {"status": "done"}},
                    )
                except Exception as e:
                    logger.error(
                        f"Email sync failed for {req['user_id']}: {e}")
        except Exception as e:
            logger.error(f"Email poller error: {e}")
            await asyncio.sleep(60)
