from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from app.config import Settings
from app.cloud import SupabaseGateway
from app.main import create_app

def production():
 return Settings(_env_file=None,environment='production',supabase_url='https://example.supabase.co',supabase_publishable_key='public-test',supabase_service_role_key='secret-test',cors_origins=['https://speakrecall.example'])

def test_production_rejects_unsafe_configuration():
 with pytest.raises(ValidationError):Settings(_env_file=None,environment='production')
 with pytest.raises(ValidationError):Settings(**{**production().model_dump(),'allow_local_ai':True})
 with pytest.raises(ValidationError):Settings(**{**production().model_dump(),'cors_origins':['*']})

def test_readiness_refuses_unconfigured_private_alpha(monkeypatch):
 async def rpc(*args,**kwargs):return {'private_enabled':False,'member':False}
 monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
 client=TestClient(create_app(production()))
 assert client.get('/api/v1/ready').status_code==503
 assert client.get('/docs').status_code==404
 assert client.get('/api/v1/cards').status_code==401

def test_open_registration_needs_both_the_setting_and_the_database(monkeypatch):
 original=httpx.AsyncClient;private=True
 def handler(request):
  if request.url.path=='/auth/v1/user':return httpx.Response(200,json={'id':str(uuid4())})
  if request.url.path.endswith('speakrecall_alpha_status'):return httpx.Response(200,json={'private_enabled':private,'member':False})
  if request.url.path=='/rest/v1/cards':return httpx.Response(200,json=[])
  raise AssertionError('unexpected request')
 monkeypatch.setattr('app.cloud.httpx.AsyncClient',lambda **kwargs:original(transport=httpx.MockTransport(handler),**kwargs))
 opened=production();opened.public_signup=True
 get=lambda settings,path:TestClient(create_app(settings)).get('/api/v1/'+path,headers={'Authorization':'Bearer test'}).status_code
 assert production().public_signup is False
 assert (get(production(),'cards'),get(opened,'cards'))==(403,403)
 private=False
 assert (get(production(),'cards'),get(production(),'ready'))==(503,503)
 assert (get(opened,'cards'),get(opened,'ready'))==(200,200)

@pytest.mark.parametrize('member,expected',[(False,403),(True,200)])
def test_api_checks_membership_after_verifying_auth_token(monkeypatch,member,expected):
 original=httpx.AsyncClient
 def handler(request):
  if request.url.path=='/auth/v1/user':return httpx.Response(200,json={'id':str(uuid4())})
  if request.url.path.endswith('speakrecall_alpha_status'):return httpx.Response(200,json={'private_enabled':True,'member':member})
  if request.url.path=='/rest/v1/cards':return httpx.Response(200,json=[])
  raise AssertionError('unexpected request')
 monkeypatch.setattr('app.cloud.httpx.AsyncClient',lambda **kwargs:original(transport=httpx.MockTransport(handler),**kwargs))
 response=TestClient(create_app(production())).get('/api/v1/cards',headers={'Authorization':'Bearer test'})
 assert response.status_code==expected

def test_deletion_request_uses_verified_user_even_when_access_is_revoked(monkeypatch):
 from app.cloud import CloudUser
 calls=[]
 async def user(self,request,**kwargs):
  assert kwargs['allow_deletion'] is True
  return CloudUser(str(uuid4()),'verified-session')
 async def rpc(self,name,body,user=None):calls.append((name,body,user))
 monkeypatch.setattr(SupabaseGateway,'user',user)
 monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
 response=TestClient(create_app(production())).post('/api/v1/account/deletion-request')
 assert response.status_code==200
 assert calls[0][0]=='speakrecall_request_deletion'
 assert calls[0][1]=={}
 assert calls[0][2].token=='verified-session'

@pytest.mark.parametrize('status,expected',[(200,200),(404,200),(500,503)])
def test_account_deletion_uses_only_the_verified_owner(monkeypatch,status,expected):
 original=httpx.AsyncClient;owner=str(uuid4());deleted=[]
 def handler(request):
  if request.url.path=='/auth/v1/user':return httpx.Response(200,json={'id':owner}) if request.headers['Authorization']=='Bearer own' else httpx.Response(401)
  if request.method=='DELETE':
   assert request.headers['apikey']=='secret-test'
   deleted.append(request.url.path);return httpx.Response(status,json={})
  raise AssertionError('unexpected request')
 monkeypatch.setattr('app.cloud.httpx.AsyncClient',lambda **kwargs:original(transport=httpx.MockTransport(handler),**kwargs))
 client=TestClient(create_app(production()));path='/api/v1/account/delete'
 assert client.post(path,json={'confirm':True}).status_code==401
 assert client.post(path,json={'confirm':True},headers={'Authorization':'Bearer other'}).status_code==401
 for body in ({},{'confirm':False},{'confirm':True,'user_id':str(uuid4())}):assert client.post(path,json=body,headers={'Authorization':'Bearer own'}).status_code==422
 assert deleted==[]
 assert client.post(path,json={'confirm':True},headers={'Authorization':'Bearer own'}).status_code==expected
 assert deleted==['/auth/v1/admin/users/'+owner]

@pytest.mark.parametrize('environment',['local','production'])
def test_authenticated_nonmember_has_access_status_but_no_cards_or_ai(monkeypatch,environment):
 original=httpx.AsyncClient;paths=[]
 def handler(request):
  paths.append(request.url.path)
  if request.url.path=='/auth/v1/user':return httpx.Response(200,json={'id':str(uuid4())})
  if request.url.path.endswith('speakrecall_alpha_status'):return httpx.Response(200,json={'private_enabled':True,'member':False})
  raise AssertionError('Nonmember reached data or AI reservation')
 monkeypatch.setattr('app.cloud.httpx.AsyncClient',lambda **kwargs:original(transport=httpx.MockTransport(handler),**kwargs))
 settings=production();settings.environment=environment
 client=TestClient(create_app(settings));headers={'Authorization':'Bearer verified-test'}
 response=client.get('/api/v1/access',headers=headers)
 assert response.status_code==200
 assert response.json()=={'authenticated':True,'private_enabled':True,'allowed':False}
 assert client.get('/api/v1/cards',headers=headers).status_code==403
 assert client.post('/api/v1/cards',headers=headers,json={'japanese':'テスト','english':'Test.'}).status_code==403
 for route,payload in [('suggest',{'japanese':'test'}),('generate',{'japanese':'test'}),('materials',{'japanese':'test','english':'Test.'}),('classify',{'japanese':'test','english':'Test.'})]:
  assert client.post('/api/v1/phrases/'+route,headers=headers,json=payload).status_code==403
 assert client.get('/api/v1/access').status_code==401
 assert all(path.endswith('/user') or path.endswith('speakrecall_alpha_status') for path in paths)
