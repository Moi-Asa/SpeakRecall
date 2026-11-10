from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient
from app.config import Settings
from app.main import create_app
from app.cloud import SupabaseGateway
from app.demo_voice import DemoVoiceService


def config(enabled=True):
    return Settings(_env_file=None,voice_enabled=True,voice_demo_enabled=enabled,
        voice_monthly_budget_microusd=1000000,openai_api_key='test',
        supabase_url='https://example.supabase.co',supabase_publishable_key='test',supabase_service_role_key='secret')


def test_demo_disabled_by_default_and_anonymous_access_only_when_enabled():
    assert Settings(_env_file=None).voice_demo_enabled is False
    assert TestClient(create_app(config(False))).get('/api/v1/demo/voice/access').status_code==403
    response=TestClient(create_app(config())).get('/api/v1/demo/voice/access')
    assert response.status_code==200 and response.json()['daily_operations']==6


def test_demo_uses_hashed_connection_not_spoofed_forwarded_header(monkeypatch):
    actors=[]
    async def evaluate(self,user,card,value):
        actors.append(user.id)
        assert self.q['prompt']=='日本語' and len(user.id)==64 and user.id!='testclient'
        return {'label':'Perfect'}
    monkeypatch.setattr(DemoVoiceService,'evaluate',evaluate)
    client=TestClient(create_app(config()))
    body={'request_id':str(uuid4()),'exercise_id':'demo','transcript':'Hello',
          'question':{'prompt':'日本語','reference':'Hello'}}
    for address in ['1.2.3.4','8.8.8.8']:
        assert client.post('/api/v1/demo/voice/evaluations',json=body,headers={'X-Forwarded-For':address}).status_code==200
    assert actors[0]==actors[1]
    body['question']['prompt']='x'*301
    assert client.post('/api/v1/demo/voice/evaluations',json=body).status_code==422


def test_demo_quota_rejects_before_provider_and_uses_separate_accounting(monkeypatch):
    async def rpc(self,name,body,**kwargs):
        assert name=='speakrecall_begin_demo_voice'
        assert 'p_user' not in body and len(body['p_actor'])==64
        return {'error':'voice_quota'}
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    client=TestClient(create_app(config()))
    response=client.post('/api/v1/demo/voice/evaluations',json={
        'request_id':str(uuid4()),'exercise_id':'demo','transcript':'Hello',
        'question':{'prompt':'挨拶して','reference':'Hello'}})
    assert response.status_code==429 and response.json()['detail']['code']=='voice_quota'
    assert client.post('/api/v1/demo/voice/transcriptions/'+str(uuid4()),content=b'not WAV').status_code==415
