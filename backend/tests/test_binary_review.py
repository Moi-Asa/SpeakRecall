from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from app.cloud import CloudUser, SupabaseGateway
from app.main import create_app
from tests.test_cloud import config

def payload():
    return {'history_version':3,'complete':True,'schedule':True,'attempts':[{
        'event_id':str(uuid4()),'session_id':str(uuid4()),'is_recalled':True,'self_rating':'recalled',
        'exercise_id':'card-sentence','input_mode':'flashcard','answer':None,'ai_result':None,
        'prompt':'テスト','reference':'Test.','practiced_at':'2026-11-09T01:00:00Z'}]}

@pytest.mark.parametrize('questions',[1,4])
def test_binary_history_routes_owned_rpc_without_ai(monkeypatch,questions):
    calls=[]
    async def user(self,request):return CloudUser(str(uuid4()),'user-jwt')
    async def rpc(self,name,body,**kwargs):calls.append((name,body,kwargs))
    async def no_ai(*args,**kwargs):raise AssertionError('Review must not reserve AI')
    monkeypatch.setattr(SupabaseGateway,'user',user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    monkeypatch.setattr(SupabaseGateway,'begin',no_ai)
    data=payload();data['attempts']=[{**data['attempts'][0],'event_id':str(uuid4())} for _ in range(questions)]
    response=TestClient(create_app(config())).post(f'/api/v1/cards/{uuid4()}/attempts',json=data)
    assert response.status_code==200
    assert calls[0][0]=='speakrecall_attempts_v3'
    assert calls[0][1]['p_attempts'][0]['is_recalled'] is True
    assert calls[0][1]['p_attempts'][0]['session_id']==data['attempts'][0]['session_id']
    assert calls[0][2]['user'].token=='user-jwt'

def test_optional_grammar_values_reach_the_database_unchanged(monkeypatch):
    # The database compares the whole label with the saved material, including an empty primary skill.
    calls=[]
    async def user(self,request):return CloudUser(str(uuid4()),'user-jwt')
    async def rpc(self,name,body,**kwargs):calls.append(body)
    monkeypatch.setattr(SupabaseGateway,'user',user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    grammar={'tense_time':'past','aspect':'simple','polarity':'affirmative','sentence_type':'statement','structures':[],'primary_skill':None}
    data=payload();data['attempts'][0].update(question_id='q1',category='application',grammar=grammar)
    response=TestClient(create_app(config())).post(f'/api/v1/cards/{uuid4()}/attempts',json=data)
    assert response.status_code==200
    assert calls[0]['p_attempts'][0]['grammar']==grammar
    assert calls[0]['p_attempts'][0]['answer'] is None

@pytest.mark.parametrize('change',['version','flag','missing_session','mixed_session','five_questions'])
def test_binary_history_rejects_mixed_or_ambiguous_records(change):
    data=payload()
    if change=='version':data['history_version']=2
    if change=='flag':data['attempts'][0]['is_recalled']=False
    if change=='missing_session':del data['attempts'][0]['session_id']
    if change=='mixed_session':data['attempts'].append(payload()['attempts'][0])
    if change=='five_questions':data['attempts']*=5
    response=TestClient(create_app(config())).post(f'/api/v1/cards/{uuid4()}/attempts',json=data)
    assert response.status_code==422
