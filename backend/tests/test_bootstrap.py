import asyncio
from fastapi.testclient import TestClient
from app.cloud import CloudUser, SupabaseGateway
from app.main import create_app
from app.phrases import failure
from test_cloud import config


def setup(monkeypatch, allowed=True):
    calls=[]
    async def user(self, request, allow_deletion=False):
        calls.append(('auth',allow_deletion))
        return CloudUser('owner','owner-jwt')
    async def access(self, user):
        calls.append(('access',user.id))
        return {'authenticated':True,'private_enabled':True,'allowed':allowed}
    monkeypatch.setattr(SupabaseGateway,'user',user)
    monkeypatch.setattr(SupabaseGateway,'access',access)
    return calls


def test_bootstrap_authenticates_once_and_fetches_usage_alongside_paginated_rls_cards(monkeypatch):
    calls=setup(monkeypatch)
    started=asyncio.Event()
    async def rest(self, method, path, user=None):
        assert user.token=='owner-jwt'
        calls.append(('cards',path))
        started.set()
        await asyncio.sleep(0)
        return [{'id':str(i)} for i in range(500)] if 'offset=0' in path else [{'id':'last'}]
    async def rpc(self, name, body, user=None):
        await started.wait()
        calls.append(('usage',body))
        return {'used':1,'limit':30}
    monkeypatch.setattr(SupabaseGateway,'rest',rest)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    result=TestClient(create_app(config())).get('/api/v1/bootstrap')
    assert result.status_code==200
    assert len(result.json()['cards'])==501
    assert calls.count(('auth',True))==1
    assert calls.count(('access','owner'))==1
    assert ('usage',{'p_user':'owner'}) in calls
    assert result.headers['content-encoding']=='gzip'


def test_denied_bootstrap_never_fetches_private_data(monkeypatch):
    setup(monkeypatch,False)
    async def forbidden(*args,**kwargs):raise AssertionError('Private data must not be fetched')
    monkeypatch.setattr(SupabaseGateway,'rest',forbidden)
    monkeypatch.setattr(SupabaseGateway,'rpc',forbidden)
    result=TestClient(create_app(config())).get('/api/v1/bootstrap')
    assert result.status_code==200
    assert result.json()['cards']==[] and result.json()['usage'] is None


def test_usage_outage_does_not_block_cards_and_card_errors_are_not_hidden(monkeypatch):
    setup(monkeypatch)
    async def rest(*args,**kwargs):return []
    async def rpc(*args,**kwargs):raise failure(503,'database_error','unavailable')
    monkeypatch.setattr(SupabaseGateway,'rest',rest)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    client=TestClient(create_app(config()))
    assert client.get('/api/v1/bootstrap').json()['usage'] is None
    async def failed(*args,**kwargs):raise failure(503,'database_error','unavailable')
    monkeypatch.setattr(SupabaseGateway,'rest',failed)
    assert client.get('/api/v1/bootstrap').status_code==503
