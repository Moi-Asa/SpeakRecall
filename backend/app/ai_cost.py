"""OpenAI key routing and cost accounting for Free and Pro.

Every provider call goes through `CostGuard.reserve()` first. The database decides the plan from
`profiles.plan` (never from the client) and checks that plan's monthly budget (UTC month). The key
for that plan is then put in `ai_api_key` for the duration of the call. A missing key for one plan
never falls back to the other plan's key. Afterwards `settle()` replaces the reservation with the
estimated cost. Only counts, token numbers and costs are stored: no prompts, answers or keys.
"""
import json
import logging
import math
from contextvars import ContextVar
from uuid import UUID, uuid4

from openai import (APIConnectionError, APITimeoutError, AuthenticationError, InternalServerError,
                    PermissionDeniedError, RateLimitError)

logger = logging.getLogger('speakrecall.ai_cost')

# The key chosen for the current request. Provider code reads it; nothing else may.
ai_api_key: ContextVar[str | None] = ContextVar('ai_api_key', default=None)

# USD per one million tokens: (input, cached input, output). Change prices here, or with AI_PRICES_JSON.
# Cached input is billed like input until the real cached price is confirmed, so estimates stay on the high side.
DEFAULT_PRICES = {
    'gpt-6-luna': (0.10, 0.10, 0.50),
    'gpt-6.1-terra': (1.00, 1.00, 5.00),
}
# Server-side transcription (old builds only): USD per audio minute.
TRANSCRIPTION_PER_MINUTE = {'gpt-transcribe': 0.0045}
# A model without a price is reserved and charged at this rate, so it can never be free by mistake.
FALLBACK_PRICE = (2.00, 2.00, 10.00)

BUDGET_MESSAGE = '現在、無料プランのAI機能の利用上限に達しています。保存済みのカードは引き続き復習できます。'
PRO_BUDGET_MESSAGE = 'AI機能の利用が一時的に集中しています。保存済みのカードは引き続き復習できます。'


def prices(settings) -> dict:
    table = dict(DEFAULT_PRICES)
    raw = getattr(settings, 'ai_prices_json', '') or ''
    if raw:
        try:
            for model, value in json.loads(raw).items():
                if isinstance(value, (list, tuple)) and len(value) == 3 and all(isinstance(x, (int, float)) and x >= 0 for x in value):
                    table[str(model)] = tuple(float(x) for x in value)
        except (ValueError, AttributeError):
            logger.warning('ai_prices_json_ignored')
    return table


def token_cost_microusd(settings, model: str, input_tokens: int, cached_tokens: int, output_tokens: int) -> int:
    rate_in, rate_cached, rate_out = prices(settings).get(model, FALLBACK_PRICE)
    cached = max(0, min(cached_tokens or 0, input_tokens or 0))
    usd = ((input_tokens or 0) - cached) * rate_in + cached * rate_cached + (output_tokens or 0) * rate_out
    return max(0, math.ceil(usd))  # per-million rates times tokens is already micro-USD


def reserve_for_tokens(settings, model: str, input_text_chars: int, max_output_tokens: int) -> int:
    """Upper bound before the call. One token per character is more than any real input uses."""
    rate_in, _, rate_out = prices(settings).get(model, FALLBACK_PRICE)
    return max(1, math.ceil(input_text_chars * rate_in + max_output_tokens * rate_out))


def transcription_microusd(model: str, seconds: float) -> int:
    return max(1, math.ceil(TRANSCRIPTION_PER_MINUTE.get(model, 0.01) * max(seconds, 1) / 60 * 1_000_000))


def provider_error_code(error: BaseException) -> str | None:
    """Sorts provider failures so budget and key problems are never retried."""
    if isinstance(error, RateLimitError):
        code = getattr(error, 'code', None) or ''
        return 'provider_quota' if code in ('insufficient_quota', 'billing_hard_limit_reached', 'budget_exceeded') else 'provider_busy'
    if isinstance(error, (AuthenticationError, PermissionDeniedError)):
        return 'ai_not_configured'
    if isinstance(error, APITimeoutError):
        return 'generation_timeout'
    if isinstance(error, (InternalServerError, APIConnectionError)):
        return 'provider_unavailable'
    return None


class AiBudgetError(Exception):
    def __init__(self, code: str, plan: str | None = None):
        super().__init__(code)
        self.code, self.plan = code, plan

    def response(self) -> tuple[int, str, str]:
        """(status, code, message) for the app."""
        if self.code == 'free_ai_budget':
            return 429, 'free_ai_budget', BUDGET_MESSAGE
        if self.code == 'pro_ai_budget':
            return 429, 'pro_ai_budget', PRO_BUDGET_MESSAGE
        if self.code == 'ai_not_configured':
            return 503, 'ai_not_configured', 'AI生成の設定を確認できませんでした。管理者にご確認ください。'
        return 503, 'ai_budget_unavailable', 'AIの利用状況を確認できませんでした。しばらくしてからお試しください。'


def reserve_text_amount(settings, model: str, payload_chars: int, max_output_tokens: int) -> int:
    # Instructions are sent with every call; 20,000 characters is above the longest prompt.
    return reserve_for_tokens(settings, model, payload_chars + 20_000, max_output_tokens)


class CostGuard:
    def __init__(self, settings, cloud):
        self.settings, self.cloud = settings, cloud

    async def reserve(self, *, user_id: str | None, feature: str, model: str, amount: int, request_id: UUID | str | None = None) -> tuple[str, str, str]:
        """Returns (request_id, plan, api_key). Raises AiBudgetError when the plan's budget or key is missing."""
        rid = str(request_id or uuid4())
        if user_id is not None:
            try:
                user_id = str(UUID(str(user_id)))
            except ValueError:
                user_id = None  # anonymous demo actors are hashed addresses, counted as Free
        result = await self.cloud.rpc('speakrecall_reserve_ai_cost', {
            'p_request': rid, 'p_user': user_id, 'p_feature': feature[:40], 'p_model': model[:120],
            'p_reserve': int(min(max(amount, 1), 5_000_000)),
            'p_free_budget': self.settings.free_budget_microusd, 'p_pro_budget': self.settings.pro_budget_microusd})
        if not isinstance(result, dict) or result.get('allowed') is not True:
            code = result.get('error') if isinstance(result, dict) else None
            raise AiBudgetError(code or 'ai_budget_unavailable', result.get('plan') if isinstance(result, dict) else None)
        plan = result.get('plan')
        if plan not in ('free', 'pro'):
            raise AiBudgetError('ai_budget_unavailable')
        key = self.settings.openai_key(plan)
        if not key:
            await self.settle(rid, success=False, cost=0, usage={}, error='ai_not_configured')
            raise AiBudgetError('ai_not_configured', plan)
        return rid, plan, key

    async def settle(self, request_id: str, *, success: bool, cost: int | None, usage: dict, error: str | None = None):
        """Never raises: accounting must not hide the result, and the provider call is never repeated."""
        body = {key: usage.get(key) for key in ('usage_known', 'input_tokens', 'cached_tokens', 'output_tokens', 'audio_seconds', 'model') if usage.get(key) is not None}
        try:
            result = await self.cloud.rpc('speakrecall_settle_ai_cost', {
                'p_request': str(request_id), 'p_success': success, 'p_cost': cost, 'p_usage': body, 'p_error': error,
                'p_free_alert': self.settings.free_alert_microusd, 'p_pro_alert': self.settings.pro_alert_microusd})
            if isinstance(result, dict) and result.get('alert'):
                # Render keeps this line; the alert row in ai_budget_alerts makes it appear once a month.
                logger.warning('ai_budget_alert plan=%s spent_usd=%.2f', result.get('plan'), (result.get('spent_microusd') or 0) / 1_000_000)
        except Exception:
            logger.warning('ai_cost_settle_failed')

    def usage_cost(self, model: str, metrics: dict) -> int | None:
        if not metrics.get('usage_known'):
            return None
        return token_cost_microusd(self.settings, model, metrics.get('input', 0), metrics.get('cached', 0), metrics.get('output', 0))


def usage_fields(model: str, metrics: dict) -> dict:
    return {'usage_known': bool(metrics.get('usage_known')), 'model': model,
            'input_tokens': metrics.get('input') if metrics.get('usage_known') else None,
            'cached_tokens': metrics.get('cached') if metrics.get('usage_known') else None,
            'output_tokens': metrics.get('output') if metrics.get('usage_known') else None}
