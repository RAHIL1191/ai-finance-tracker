import json
import logging
from app.config import settings

logger = logging.getLogger(__name__)


async def call_ai(system_message: str, user_prompt: str, session_id: str = None) -> str:
    if not settings.EMERGENT_LLM_KEY:
        return ""
    try:
        provider = settings.AI_PROVIDER.lower()
        if provider == "anthropic":
            return await _call_anthropic(system_message, user_prompt)
        else:
            return await _call_openai(system_message, user_prompt)
    except Exception as e:
        logger.error(f"AI call failed: {e}")
        return ""


async def _call_anthropic(system_message: str, user_prompt: str) -> str:
    import anthropic
    client = anthropic.AsyncAnthropic(api_key=settings.EMERGENT_LLM_KEY)
    msg = await client.messages.create(
        model=settings.AI_MODEL,
        max_tokens=512,
        system=system_message,
        messages=[{"role": "user", "content": user_prompt}],
    )
    return msg.content[0].text


async def _call_openai(system_message: str, user_prompt: str) -> str:
    from openai import AsyncOpenAI
    client = AsyncOpenAI(api_key=settings.EMERGENT_LLM_KEY)
    resp = await client.chat.completions.create(
        model=settings.AI_MODEL,
        max_tokens=512,
        messages=[
            {"role": "system", "content": system_message},
            {"role": "user", "content": user_prompt},
        ],
    )
    return resp.choices[0].message.content


async def ai_categorize(description: str, amount: float) -> dict:
    resp = await call_ai(
        'You are a financial categorizer. Return ONLY valid JSON like '
        '{"category": "...", "subcategory": "..."}. '
        "Categories: Food & Dining, Shopping, Transportation, Entertainment, "
        "Health & Fitness, Bills & Utilities, Income, Transfers, Travel, "
        "Education, Gifts & Donations, Personal Care, Home, Business, Other",
        f"Categorize this transaction: {description} (amount: {amount})",
    )
    try:
        cleaned = resp.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
        return json.loads(cleaned)
    except Exception:
        return {"category": "Other", "subcategory": ""}
