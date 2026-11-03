from uuid import uuid4

from fastapi.testclient import TestClient

from app.cloud import CloudUser, SupabaseGateway
from app.config import Settings
from app.main import create_app
from app.phrases import failure


def config():
    return Settings(_env_file=None, supabase_url='https://example.supabase.co',
                    supabase_publishable_key='sb_publishable_test',
                    supabase_service_role_key='sb_secret_test', openai_api_key='test')


def test_unconfigured_cloud_does_not_allow_anonymous_ai():
    client = TestClient(create_app(Settings(_env_file=None, openai_api_key='test')))
    response = client.post('/api/v1/phrases/suggest', json={'japanese': 'ありえない', 'context': ''})
    assert response.status_code == 503
    assert response.json()['detail']['code'] == 'cloud_not_configured'


def test_user_requests_use_user_jwt_and_service_key_stays_server_side():
    gateway = SupabaseGateway(config())
    assert gateway.headers('access-token') == {'apikey': 'sb_publishable_test', 'Authorization': 'Bearer access-token'}
    assert gateway.headers() == {'apikey': 'sb_secret_test'}


def test_manual_save_uses_verified_owner_without_ai_reservation(monkeypatch):
    owner = str(uuid4())
    calls = []

    async def user(self, request):
        return CloudUser(owner, 'verified-token')

    async def rest(self, method, path, **kwargs):
        calls.append((method, path, kwargs))
        return [{'id': str(uuid4()), **kwargs['body']}]

    async def forbidden(*args, **kwargs):
        raise AssertionError('Manual must not reserve AI quota')

    monkeypatch.setattr(SupabaseGateway, 'user', user)
    monkeypatch.setattr(SupabaseGateway, 'rest', rest)
    monkeypatch.setattr(SupabaseGateway, 'begin', forbidden)
    client = TestClient(create_app(config()))
    response = client.post('/api/v1/cards', json={'japanese': 'ありえない', 'english': 'No way!', 'source': 'manual'})
    assert response.status_code == 200
    assert response.json()['user_id'] == owner
    assert calls[0][2]['user'].token == 'verified-token'
    assert response.json()['materials'] is None
    forged = client.post('/api/v1/cards', json={'japanese': 'a', 'english': 'b', 'user_id': str(uuid4())})
    assert forged.status_code == 422


def test_monthly_quota_rejection_never_calls_provider(monkeypatch):
    async def user(self, request):
        return CloudUser(str(uuid4()), 'token')

    async def begin(*args, **kwargs):
        raise failure(429, 'monthly_quota', 'limit')

    async def forbidden(*args, **kwargs):
        raise AssertionError('Provider must not run after quota rejection')

    monkeypatch.setattr(SupabaseGateway, 'user', user)
    monkeypatch.setattr(SupabaseGateway, 'begin', begin)
    monkeypatch.setattr('app.main.suggest_expressions', forbidden)
    client = TestClient(create_app(config()))
    response = client.post('/api/v1/phrases/suggest', headers={'X-Generation-Id': str(uuid4())},
                           json={'japanese': 'ありえない', 'context': ''})
    assert response.status_code == 429


def test_attempts_use_verified_session_and_accept_only_actual_speaking_mode(monkeypatch):
    calls=[]
    async def user(self,request):return CloudUser(str(uuid4()),'verified-token')
    async def rpc(self,name,body,user=None):calls.append((name,body,user))
    monkeypatch.setattr(SupabaseGateway,'user',user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    client=TestClient(create_app(config()))
    attempt={'event_id':str(uuid4()),'exercise_id':'original','input_mode':'flashcard','answer':None,'ai_result':None,'self_rating':'good','prompt':'問題','reference':'Answer.','practiced_at':'2026-11-03T00:00:00Z'}
    path=f'/api/v1/cards/{uuid4()}/attempts'
    response=client.post(path,json={'attempts':[attempt],'complete':True,'schedule':False})
    assert response.status_code==200
    assert calls[0][0]=='speakrecall_attempts'
    assert calls[0][1]['p_schedule'] is False
    assert calls[0][2].token=='verified-token'
    assert client.post(path,json={'attempts':[{**attempt,'input_mode':'text'}]}).status_code==422
    assert client.post(path,json={'attempts':[{**attempt,'answer':'fabricated'}]}).status_code==422
