import asyncio
import copy
import json
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from app.cloud import CloudUser,SupabaseGateway
from app.main import create_app
from app.material_worker import process_one
from app.phrases import ConfirmedMaterials,ai_metrics,failure
from tests.test_cloud import config

FIXTURE=json.loads((Path(__file__).resolve().parents[2]/'scripts/evals/curated_v2.json').read_text(encoding='utf-8'))[0]

def job():return {'id':str(uuid4()),'lease_token':str(uuid4()),'payload':{'japanese':FIXTURE['japanese'],'english':FIXTURE['english'],'context':''}}

def test_save_and_retry_use_owned_transaction_no_provider(monkeypatch):
    calls=[]
    async def user(self,request):return CloudUser(str(uuid4()),'owned-jwt')
    async def rpc(self,name,body,**kwargs):calls.append((name,body,kwargs));return {'id':body['p_card'],'material_status':'pending','materials':None}
    async def forbidden(*args,**kwargs):raise AssertionError('Save must not await provider')
    monkeypatch.setattr(SupabaseGateway,'user',user);monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    monkeypatch.setattr('app.main.generate_materials',forbidden)
    client=TestClient(create_app(config()));card=str(uuid4())
    data={'id':card,'generation_id':str(uuid4()),'japanese':'保存する','english':'Save it.'}
    result=client.post('/api/v1/cards/ai',json=data)
    assert result.status_code==200 and result.json()['materials'] is None
    assert calls[0][0]=='speakrecall_save_ai' and calls[0][2]['user'].token=='owned-jwt'
    assert client.post(f'/api/v1/cards/{card}/materials/retry',json={}).status_code==200
    assert calls[-1][0]=='speakrecall_retry_materials'
    assert client.post('/api/v1/cards/ai',json={**data,'user_id':str(uuid4())}).status_code==422

def test_worker_generates_valid_five_plus_two_and_records_actual_usage(monkeypatch):
    claimed=job();calls=[]
    class Gateway:
        async def rpc(self,name,body):calls.append((name,body));return claimed if name.endswith('claim_material') else None
    async def generate(payload,settings):
        ai_metrics.get().update(calls=1,input=200,output=300,usage_known=True)
        return ConfirmedMaterials.model_validate(FIXTURE['materials'])
    monkeypatch.setattr('app.material_worker.generate_materials',generate)
    assert asyncio.run(process_one(config(),Gateway())) is True
    finish=calls[-1][1]
    assert finish['p_token']==claimed['lease_token'] and finish['p_error'] is None
    assert len(finish['p_result']['variations'])==5 and len(finish['p_result']['conversations'])==2
    assert finish['p_metrics']['input']==200 and finish['p_metrics']['estimated_cost_usd']>0

@pytest.mark.parametrize('code,retry',[('generation_timeout',True),('provider_busy',True),('invalid_materials',False),('provider_quota',False)])
def test_worker_failure_keeps_card_and_records_bounded_retry(monkeypatch,code,retry):
    calls=[]
    class Gateway:
        async def rpc(self,name,body):calls.append((name,body));return job() if name.endswith('claim_material') else None
    async def generate(*args):raise failure(503,code,'Private provider text must not be stored')
    monkeypatch.setattr('app.material_worker.generate_materials',generate)
    asyncio.run(process_one(config(),Gateway()))
    body=calls[-1][1];assert body['p_result'] is None and body['p_error']==code and body['p_retry']==retry
    assert body['p_metrics']['estimated_cost_usd'] is None
    assert 'Private provider text' not in json.dumps(body)

def test_commit_lost_response_only_retries_database_not_provider(monkeypatch):
    provider_calls=[];commits=[]
    class Gateway:
        async def rpc(self,name,body):
            if name.endswith('claim_material'):return job()
            commits.append(copy.deepcopy(body))
            if len(commits)==1:raise ConnectionError('lost response')
    async def generate(*args):provider_calls.append(1);return ConfirmedMaterials.model_validate(FIXTURE['materials'])
    async def no_sleep(*args):pass
    monkeypatch.setattr('app.material_worker.generate_materials',generate);monkeypatch.setattr('app.material_worker.asyncio.sleep',no_sleep)
    asyncio.run(process_one(config(),Gateway()))
    assert len(provider_calls)==1 and len(commits)==2 and commits[0]==commits[1]

def test_no_job_or_cancelled_worker_never_finishes_a_card(monkeypatch):
    calls=[]
    class Empty:
        async def rpc(self,*args):return None
    assert asyncio.run(process_one(config(),Empty())) is False
    class Gateway:
        async def rpc(self,name,body):calls.append(name);return job()
    async def cancel(*args):raise asyncio.CancelledError()
    monkeypatch.setattr('app.material_worker.generate_materials',cancel)
    with pytest.raises(asyncio.CancelledError):asyncio.run(process_one(config(),Gateway()))
    assert calls==['speakrecall_claim_material']
