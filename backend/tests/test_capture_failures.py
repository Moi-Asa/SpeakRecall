"""Failure-stage coverage; never expires or revokes a real account's token."""
import pytest
from app.cloud import SupabaseGateway
from fastapi import HTTPException
from tests.test_mcp import gateway,client,headers,CARD
from tests.test_conversation_capture import phrase


@pytest.mark.parametrize('stage',['owner','save_conversation_authorized'])
def test_expiry_before_or_during_save_is_401_not_a_success(gateway,monkeypatch,stage):
    original=SupabaseGateway.rpc
    async def rpc(self,name,body,user=None):
        if name.endswith('_'+stage):
            return {} if stage=='owner' else {'status':'unauthorized'}
        return await original(self,name,body,user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    response=client().post('/mcp',headers=headers(),json={'jsonrpc':'2.0','id':1,'method':'tools/call',
        'params':{'name':'save_conversation_phrases','arguments':{'items':[phrase()]}}})
    assert response.status_code==401
    assert response.json()['error']=='invalid_token'
    assert '再接続' in response.json()['message']
    assert 'resource_metadata=' in response.headers['www-authenticate']
    assert 'result' not in response.json()


@pytest.mark.parametrize('result',[
    {'status':'monthly_quota','saved':0,'items':[]},
    {'status':'daily_limit','saved':0,'items':[]},
    {'status':'completed','saved':1,'duplicates':0,'items':[]},
    {'status':'completed','saved':1,'duplicates':0,'items':[{'index':0,'status':'saved','card_id':CARD},{'index':1,'status':'saved','card_id':CARD}]},
])
def test_partial_and_full_failures_are_never_a_success(gateway,monkeypatch,result):
    original=SupabaseGateway.rpc
    async def rpc(self,name,body,user=None):
        if name.endswith('_save_conversation_authorized'):return result
        return await original(self,name,body,user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    response=client().post('/mcp',headers=headers(),json={'jsonrpc':'2.0','id':1,'method':'tools/call',
        'params':{'name':'save_conversation_phrases','arguments':{'items':[phrase()]}}})
    assert response.json()['result']['isError'] is True


def test_transport_failure_does_not_leak_details_or_retry_a_write(gateway,monkeypatch):
    original=SupabaseGateway.rpc;writes=[]
    async def rpc(self,name,body,user=None):
        if name.endswith('_save_conversation_authorized'):
            writes.append(body)
            raise HTTPException(503,'private provider response')
        return await original(self,name,body,user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    response=client().post('/mcp',headers=headers(),json={'jsonrpc':'2.0','id':1,'method':'tools/call',
        'params':{'name':'save_conversation_phrases','arguments':{'items':[phrase()]}}})
    assert response.json()['result']['isError'] is True
    assert 'private provider response' not in response.text
    assert len(writes)==1


@pytest.mark.parametrize('generation',['pending','monthly_quota','unavailable'])
def test_saved_phrase_is_separate_from_material_generation(gateway,monkeypatch,generation):
    original=SupabaseGateway.rpc
    saved={'status':'completed','saved':1,'duplicates':0,'items':[
        {'index':0,'status':'saved','card_id':CARD,'generation_status':generation}]}
    async def rpc(self,name,body,user=None):
        if name.endswith('_save_conversation_authorized'):return saved
        return await original(self,name,body,user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    response=client().post('/mcp',headers=headers(),json={'jsonrpc':'2.0','id':1,'method':'tools/call',
        'params':{'name':'save_conversation_phrases','arguments':{'items':[phrase()]}}})
    result=response.json()['result']
    assert result['isError'] is False
    assert result['structuredContent']==saved
