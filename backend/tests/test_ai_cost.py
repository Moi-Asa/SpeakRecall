"""Free/Pro key routing and the cost ledger, with every provider and database call faked."""
import asyncio
import json
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from openai import AsyncOpenAI
from pydantic import SecretStr

from app.ai_cost import (AiBudgetError, BUDGET_MESSAGE, CostGuard, provider_error_code, reserve_text_amount,
                         token_cost_microusd)
from app.cloud import CloudUser, SupabaseGateway
from app.config import Settings
from app.main import create_app
from app.material_worker import process_one
from app.phrases import ConfirmedMaterials, ai_metrics
from app.voice import VoiceService
from tests.test_material_worker import FIXTURE, job
from tests.test_phrases import SUGGESTION, completed

pytestmark = pytest.mark.real_cost_guard
OPTIONS = {'main': {'english': SUGGESTION['english'], 'explanation': '丁寧な依頼です。'}, 'alternatives': []}


def settings(**values):
    base = dict(_env_file=None, supabase_url='https://example.supabase.co', supabase_publishable_key='sb_publishable_test',
                supabase_service_role_key='sb_secret_test', openai_api_key_free=SecretStr('free-key'),
                openai_api_key_pro=SecretStr('pro-key'), voice_enabled=True, voice_monthly_budget_microusd=1_000_000)
    base.update(values)
    return Settings(**base)


class Ledger:
    """Answers the two ledger RPCs like the SQL does; the plan always comes from here, never the client."""
    def __init__(self, plan='free', error=None):
        self.plan, self.error, self.calls = plan, error, []

    async def __call__(self, name, body):
        self.calls.append((name, body))
        if name == 'speakrecall_reserve_ai_cost':
            return {'error': self.error, 'plan': self.plan} if self.error else {'allowed': True, 'plan': self.plan}
        if name == 'speakrecall_settle_ai_cost':
            return {'settled': True, 'plan': self.plan, 'spent_microusd': 0, 'alert': False}
        return None

    def named(self, name):
        return [body for call, body in self.calls if call == name]


def test_each_plan_uses_only_its_own_key():
    split = settings()
    assert split.openai_key('free') == 'free-key' and split.openai_key('pro') == 'pro-key'
    only_free = settings(openai_api_key_pro=SecretStr(''))
    assert only_free.openai_key('pro') == ''  # never the Free key
    only_pro = settings(openai_api_key_free=SecretStr(''), openai_api_key=SecretStr('legacy'))
    assert only_pro.openai_key('free') == ''  # the old single key does not refill a missing split key
    legacy = settings(openai_api_key_free=SecretStr(''), openai_api_key_pro=SecretStr(''), openai_api_key=SecretStr('legacy'))
    assert legacy.openai_key('free') == legacy.openai_key('pro') == 'legacy'
    assert 'free-key' not in repr(split) and 'pro-key' not in repr(split)


@pytest.mark.parametrize('plan,key', [('free', 'free-key'), ('pro', 'pro-key')])
def test_api_request_uses_the_server_plan_key(monkeypatch, plan, key):
    ledger, seen, rpc_calls = Ledger(plan), [], []

    async def user(self, request): return CloudUser(str(uuid4()), 'jwt')
    async def rpc(self, name, body, user=None):
        rpc_calls.append(name)
        if name.endswith('_ai_cost'): return await ledger(name, body)
        if name == 'speakrecall_begin_ai': return {'cached': False, 'request_id': str(uuid4())}
        return None
    def handler(request):
        seen.append(request.headers['authorization'])
        response = json.loads(completed(OPTIONS).content)
        response['usage'] = {'input_tokens': 1000, 'output_tokens': 200, 'total_tokens': 1200,
                             'input_tokens_details': {'cached_tokens': 400}}
        return httpx.Response(200, json=response)
    original = httpx.AsyncClient
    monkeypatch.setattr('app.phrases.AsyncOpenAI', lambda **kw: AsyncOpenAI(http_client=original(transport=httpx.MockTransport(handler)), **kw))
    monkeypatch.setattr(SupabaseGateway, 'user', user)
    monkeypatch.setattr(SupabaseGateway, 'rpc', rpc)
    client = TestClient(create_app(settings(quick_suggestions=False)))
    # A plan in the body is refused; a plan in a header is ignored and never reaches the reservation.
    assert client.post('/api/v1/phrases/suggest', headers={'X-Generation-Id': str(uuid4())},
                       json={'japanese': '聞き直したい', 'context': '', 'plan': 'pro'}).status_code == 422
    response = client.post('/api/v1/phrases/suggest', headers={'X-Generation-Id': str(uuid4()), 'X-Plan': 'pro'},
                           json={'japanese': '聞き直したい', 'context': ''})
    assert response.status_code == 200, response.text
    assert seen == [f'Bearer {key}']
    reserve = ledger.named('speakrecall_reserve_ai_cost')[0]
    assert set(reserve) == {'p_request', 'p_user', 'p_feature', 'p_model', 'p_reserve', 'p_free_budget', 'p_pro_budget'}
    assert reserve['p_free_budget'] == 30_000_000
    assert rpc_calls.index('speakrecall_reserve_ai_cost') < rpc_calls.index('speakrecall_begin_ai')
    settle = ledger.named('speakrecall_settle_ai_cost')[0]
    assert settle['p_success'] is True and settle['p_usage']['cached_tokens'] == 400
    assert settle['p_cost'] == token_cost_microusd(settings(), 'gpt-6-luna', 1000, 400, 200)
    assert 'free-key' not in response.text and 'pro-key' not in response.text


def test_free_budget_stops_before_the_card_allowance_and_provider(monkeypatch):
    ledger, rpc_calls = Ledger('free', 'free_ai_budget'), []

    async def user(self, request): return CloudUser(str(uuid4()), 'jwt')
    async def rpc(self, name, body, user=None):
        rpc_calls.append(name)
        return await ledger(name, body)
    def handler(request): raise AssertionError('No provider call after the budget is full')
    original = httpx.AsyncClient
    monkeypatch.setattr('app.phrases.AsyncOpenAI', lambda **kw: AsyncOpenAI(http_client=original(transport=httpx.MockTransport(handler)), **kw))
    monkeypatch.setattr(SupabaseGateway, 'user', user)
    monkeypatch.setattr(SupabaseGateway, 'rpc', rpc)
    response = TestClient(create_app(settings())).post('/api/v1/phrases/suggest', headers={'X-Generation-Id': str(uuid4())},
                                                       json={'japanese': '聞き直したい', 'context': ''})
    assert response.status_code == 429
    assert response.json()['detail'] == {'code': 'free_ai_budget', 'message': BUDGET_MESSAGE}
    assert rpc_calls == ['speakrecall_reserve_ai_cost']  # no card allowance used, no begin


def test_missing_pro_key_never_borrows_the_free_key():
    ledger = Ledger('pro')
    guard = CostGuard(settings(openai_api_key_pro=SecretStr('')), type('Cloud', (), {'rpc': lambda self, n, b: ledger(n, b)})())
    with pytest.raises(AiBudgetError) as caught:
        asyncio.run(guard.reserve(user_id=str(uuid4()), feature='suggest', model='gpt-6-luna', amount=10))
    assert caught.value.code == 'ai_not_configured'
    settle = ledger.named('speakrecall_settle_ai_cost')[0]
    assert settle['p_cost'] == 0 and settle['p_success'] is False


def test_settle_failure_never_raises_or_repeats():
    class Broken:
        async def rpc(self, name, body): raise RuntimeError('database down')
    asyncio.run(CostGuard(settings(), Broken()).settle('id', success=True, cost=1, usage={}))


def test_worker_uses_the_job_owner_plan_and_does_not_retry_a_full_budget(monkeypatch):
    owner = str(uuid4())
    for plan, error in (('pro', None), ('free', 'free_ai_budget')):
        ledger, claimed, keys = Ledger(plan, error), {**job(), 'user_id': owner}, []

        class Gateway:
            async def rpc(self, name, body):
                if name.endswith('claim_material'): return claimed
                return await ledger(name, body)
        async def generate(payload, s):
            from app.ai_cost import ai_api_key
            keys.append(ai_api_key.get())
            ai_metrics.get().update(calls=1, input=200, output=300, usage_known=True)
            return ConfirmedMaterials.model_validate(FIXTURE['materials'])
        monkeypatch.setattr('app.material_worker.generate_materials', generate)
        assert asyncio.run(process_one(settings(), Gateway())) is True
        reserve = ledger.named('speakrecall_reserve_ai_cost')[0]
        assert reserve['p_user'] == owner and reserve['p_request'] == claimed['lease_token']
        finish = [body for name, body in ledger.calls if name == 'speakrecall_finish_material'][0]
        if error:
            assert keys == [] and finish['p_error'] == 'free_ai_budget' and finish['p_retry'] is False
            assert ledger.named('speakrecall_settle_ai_cost') == []
        else:
            assert keys == ['pro-key'] and finish['p_error'] is None
            assert ledger.named('speakrecall_settle_ai_cost')[0]['p_cost'] == token_cost_microusd(settings(), 'gpt-6.1-terra', 200, 0, 300)


def test_voice_uses_plan_key_and_free_budget_message(monkeypatch):
    for plan, error in (('pro', None), ('free', 'free_ai_budget')):
        ledger, seen = Ledger(plan, error), []

        class Cloud:
            calls = []
            async def rpc(self, name, body, **kw):
                if name.endswith('_ai_cost'): return await ledger(name, body)
                return {'allowed': True}
            async def rest(self, *args, **kw): self.calls.append((args, kw))
        cloud = Cloud()
        async def provider(metrics):
            from app.ai_cost import ai_api_key
            seen.append(ai_api_key.get())
            metrics.update(model='gpt-6-luna', input_tokens=100, output_tokens=20)
            return {'ok': True}
        service = VoiceService(settings(), cloud)
        user = CloudUser(str(uuid4()), 'jwt')
        if error:
            with pytest.raises(Exception) as caught:
                asyncio.run(service.perform(user, uuid4(), 'evaluate', b'x', provider))
            assert caught.value.status_code == 429 and caught.value.detail['code'] == 'free_ai_budget'
            assert seen == [] and cloud.calls[-1][1]['body']['status'] == 'failed'
        else:
            assert asyncio.run(service.perform(user, uuid4(), 'evaluate', b'x', provider)) == {'ok': True}
            assert seen == ['pro-key']
            assert ledger.named('speakrecall_settle_ai_cost')[0]['p_cost'] == token_cost_microusd(settings(), 'gpt-6-luna', 100, 0, 20)


def test_reservation_covers_the_largest_answer_and_unknown_models_cost_more():
    s = settings()
    reserve = reserve_text_amount(s, 'gpt-6.1-terra', 2000, 3600)
    assert reserve >= token_cost_microusd(s, 'gpt-6.1-terra', 22000, 0, 3600)
    assert token_cost_microusd(s, 'unknown-model', 1000, 0, 1000) > token_cost_microusd(s, 'gpt-6.1-terra', 1000, 0, 1000)
    override = settings(ai_prices_json='{"gpt-6-luna":[1,0.5,2]}')
    assert token_cost_microusd(override, 'gpt-6-luna', 1000, 0, 1000) == 3000


def test_provider_errors_are_sorted_so_budget_and_key_problems_are_not_retried():
    from openai import APIConnectionError, AuthenticationError, InternalServerError, RateLimitError
    request = httpx.Request('POST', 'https://api.openai.com/v1/responses')
    def error(cls, status, code=None):
        response = httpx.Response(status, request=request, json={'error': {'code': code, 'message': 'secret'}})
        return cls('secret', response=response, body={'code': code})
    assert provider_error_code(error(RateLimitError, 429, 'insufficient_quota')) == 'provider_quota'
    assert provider_error_code(error(RateLimitError, 429, 'rate_limit_exceeded')) == 'provider_busy'
    assert provider_error_code(error(AuthenticationError, 401)) == 'ai_not_configured'
    assert provider_error_code(error(InternalServerError, 500)) == 'provider_unavailable'
    assert provider_error_code(APIConnectionError(request=request)) == 'provider_unavailable'
