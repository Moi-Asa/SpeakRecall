import json
from uuid import uuid4

from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.cloud import CloudUser, SupabaseGateway
from app.diagnostics import failure_info, validation_issues
from app.main import create_app
from app.phrases import GeneratedConversation
from tests.test_cloud import config


def test_validation_diagnostics_omit_input_and_raw_messages():
    try:
        GeneratedConversation(category='conversation',grammar=None,context='private-learner-text'*20, prompt='task', partner='partner', reference='answer')
    except ValidationError as error:
        issues=validation_issues(error)
    assert issues==[{'path':'context','type':'string_too_long'}]
    assert 'private-learner-text' not in json.dumps(issues)
    assert failure_info(ValueError('secret-provider-message'))['code']=='internal_error'


def test_failed_generation_records_diagnostics_and_preserves_original_error(monkeypatch):
    request_id=str(uuid4());records=[];finishes=[]
    async def user(self,request):return CloudUser(str(uuid4()),'token')
    async def begin(*args):return request_id,{'cached':False}
    async def provider(*args):raise HTTPException(502,detail={'code':'invalid_materials','reason':'target_mismatch','issues':[{'path':'variations.1.reference','type':'value_error'}]})
    async def finish(self,*args):finishes.append(args)
    monkeypatch.setattr(SupabaseGateway,'user',user)
    monkeypatch.setattr(SupabaseGateway,'begin',begin)
    monkeypatch.setattr(SupabaseGateway,'finish',finish)
    monkeypatch.setattr('app.main.suggest_expressions',provider)
    monkeypatch.setattr('app.main.write_failure',records.append)
    response=TestClient(create_app(config())).post('/api/v1/phrases/suggest',headers={'X-Generation-Id':str(uuid4())},json={'japanese':'private-learner-text'})
    assert response.status_code==502
    assert response.json()['detail']['request_id']==request_id
    assert records[0]['reason']=='target_mismatch'
    assert records[0]['prompt_version']
    assert 'private-learner-text' not in json.dumps(records)
    assert finishes[0][1] is False
    assert finishes[0][2]['failure']==records[0]


def test_gateway_persists_failed_diagnostics_after_accounting(monkeypatch):
    import asyncio
    calls=[]
    async def rest(self,method,path,**kwargs):calls.append((method,path,kwargs))
    monkeypatch.setattr(SupabaseGateway,'rest',rest)
    request_id=str(uuid4());data={'failure':{'code':'invalid_materials'}}
    asyncio.run(SupabaseGateway(config()).finish(request_id,False,data,{'calls':1,'input':2,'output':3}))
    assert calls[0][1]=='rpc/speakrecall_finish_ai'
    assert calls[1][1]==f'ai_requests?id=eq.{request_id}&status=eq.failed'
    assert calls[1][2]['body']=={'result':data}
