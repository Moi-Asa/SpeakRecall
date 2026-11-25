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

def test_cards_embed_bounded_owner_history_without_extra_ai_requests(monkeypatch):
    from urllib.parse import parse_qs
    owner=CloudUser(str(uuid4()),'verified-token');calls=[]
    async def user(self,request):return owner
    async def rest(self,method,path,**kwargs):
        calls.append(path)
        query=parse_qs(path.split('?',1)[1])
        assert kwargs['user'] is owner
        assert method=='GET'
        assert query['recent_attempts.limit']==['20']
        assert query['recent_reviews.limit']==['20']
        assert query['recent_attempts.order']==['practiced_at.desc,event_id.asc']
        assert query['limit']==['500'];assert query['offset']==['500']
        select=query['select'][0]
        assert 'recent_attempts:practice_attempts(event_id,self_rating,practiced_at)' in select
        assert 'recent_reviews:review_history(event_id,rating,practiced_at)' in select
        assert '!inner' not in select
        return [{'id':'owned-card','recent_attempts':[],'recent_reviews':[]}]
    async def forbidden(*args,**kwargs):raise AssertionError('Review cannot reserve quota or call AI')
    monkeypatch.setattr(SupabaseGateway,'user',user);monkeypatch.setattr(SupabaseGateway,'rest',rest);monkeypatch.setattr(SupabaseGateway,'begin',forbidden)
    client=TestClient(create_app(config()))
    response=client.get('/api/v1/cards?offset=500')
    assert response.status_code==200;assert len(calls)==1
    assert response.json()[0]['id']=='owned-card'


def test_optional_history_failure_falls_back_to_basic_cards_with_same_user(monkeypatch):
    owner=CloudUser(str(uuid4()),'verified-token');calls=[]
    async def user(self,request):return owner
    async def rest(self,method,path,**kwargs):
        assert kwargs['user'] is owner;calls.append(path)
        if 'recent_attempts' in path:raise failure(503,'database_error','safe error')
        return [{'id':'legacy-card','review_history':[{'count':0}]}]
    monkeypatch.setattr(SupabaseGateway,'user',user);monkeypatch.setattr(SupabaseGateway,'rest',rest)
    response=TestClient(create_app(config())).get('/api/v1/cards')
    assert response.status_code==200;assert len(calls)==2
    assert 'recent_attempts' not in calls[-1]
    assert response.json()[0]['id']=='legacy-card'


def test_card_priority_metadata_never_bypasses_invitation_guard(monkeypatch):
    async def denied(self,request):raise failure(403,'invite_required','not invited')
    async def forbidden(*args,**kwargs):raise AssertionError('Denied user must not read histories')
    monkeypatch.setattr(SupabaseGateway,'user',denied);monkeypatch.setattr(SupabaseGateway,'rest',forbidden)
    assert TestClient(create_app(config())).get('/api/v1/cards').status_code==403

def test_tagged_attempts_use_owned_v2_rpc_and_keep_client_owner_forbidden(monkeypatch):
    calls=[];owner=CloudUser(str(uuid4()),'verified-token')
    async def user(self,request):return owner
    async def rpc(self,name,body,user=None):calls.append((name,body,user))
    monkeypatch.setattr(SupabaseGateway,'user',user);monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    attempt={'event_id':str(uuid4()),'exercise_id':'card-q1','input_mode':'flashcard','answer':None,'ai_result':None,'self_rating':'hard','prompt':'問題','reference':'Answer.','practiced_at':'2026-11-05T00:00:00Z','question_id':'q1','category':'application','grammar':{'tense_time':'past','aspect':'simple','polarity':'negative','sentence_type':'statement','structures':[],'primary_skill':'negative'}}
    client=TestClient(create_app(config()));path=f'/api/v1/cards/{uuid4()}/attempts'
    assert client.post(path,json={'attempts':[attempt],'complete':False,'schedule':True}).status_code==200
    assert calls[0][0]=='speakrecall_attempts_v2';assert calls[0][2] is owner
    assert calls[0][1]['p_attempts'][0]['question_id']=='q1'
    assert calls[0][1]['p_attempts'][0]['answer'] is None
    assert client.post(path,json={'attempts':[{**attempt,'user_id':str(uuid4())}]}).status_code==422


def test_the_ready_made_sample_is_a_valid_card():
 import json,re
 from pathlib import Path
 from app.cloud import CardInput, SupabaseGateway
 source=(Path(__file__).parents[2]/'shared'/'samplePhrase.ts').read_text(encoding='utf-8')
 sample=json.loads(re.search(r'samplePhrase:PhraseDraft=(\{.*\});',source,re.S).group(1))
 materials=sample.pop('materials');sample.pop('explanation')
 materials['practiceType']=materials.pop('practice_type');materials['targetExpression']=materials.pop('target_structure')
 body=SupabaseGateway.card_body(None,CardInput(**sample,materials=materials,legacy_id='speakrecall-sample-v1'))
 assert (body['source'],body['practice_type'],body['target_expression'])==('ai','pattern','end up + -ing')
 assert len(body['materials']['variations'])==5 and len(body['materials']['conversations'])==2
 assert body['materials']['expressionInsight']['english']==body['english']
