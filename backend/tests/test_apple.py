import json
from urllib.parse import parse_qs
from uuid import uuid4

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

KEY=ec.generate_private_key(ec.SECP256R1())
PEM=KEY.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()).decode()

def settings(**values):
 base=dict(_env_file=None,environment='production',supabase_url='https://example.supabase.co',supabase_publishable_key='public-test',supabase_service_role_key='secret-test',cors_origins=['https://speakrecall.example'],apple_team_id='TEAM123456',apple_key_id='KEY1234567',apple_private_key=PEM)
 return Settings(**{**base,**values})

def run(monkeypatch,body,*,config=None,linked=True,token=200,revoke=200,sub='apple-user',aud='com.moiasa.speakrecall',issued=None):
 original=httpx.AsyncClient;calls=[];owner=str(uuid4())
 def handler(request):
  path=request.url.path
  if path=='/auth/v1/user':return httpx.Response(200,json={'id':owner,'identities':[{'provider':'google','identity_data':{'sub':'other'}}]+([{'provider':'apple','identity_data':{'sub':'apple-user'}}] if linked else [])})
  if request.url.host=='appleid.apple.com':
   form={k:v[0] for k,v in parse_qs(request.content.decode()).items()}
   calls.append((path,form))
   if path=='/auth/token':
    claims={'iss':'https://appleid.apple.com','aud':aud,'sub':sub}
    return httpx.Response(token,json=issued if issued is not None else {'id_token':jwt.encode(claims,'x'*32,algorithm='HS256'),'refresh_token':'refresh-test','access_token':'a'})
   return httpx.Response(revoke)
  if request.method=='DELETE':calls.append(('delete',path));return httpx.Response(200,json={})
  raise AssertionError('unexpected request')
 for module in ('cloud','apple'):monkeypatch.setattr(f'app.{module}.httpx.AsyncClient',lambda **kwargs:original(transport=httpx.MockTransport(handler),**kwargs))
 response=TestClient(create_app(config or settings())).post('/api/v1/account/delete',json=body,headers={'Authorization':'Bearer own'})
 return response,calls

@pytest.mark.parametrize('key',[PEM,PEM.replace('\n','\\n')])
def test_the_link_ends_before_the_account_is_deleted(monkeypatch,key):
 response,calls=run(monkeypatch,{'confirm':True,'apple_code':'code-test'},config=settings(apple_private_key=key))
 assert response.json()=={'status':'deleted','apple':'revoked'}
 assert [path for path,_ in calls]==['/auth/token','/auth/revoke','delete']
 token,revoked=calls[0][1],calls[1][1]
 assert (token['code'],token['grant_type'],token['client_id'])==('code-test','authorization_code','com.moiasa.speakrecall')
 assert 'redirect_uri' not in token
 assert (revoked['token'],revoked['token_type_hint'])==('refresh-test','refresh_token')
 secret=jwt.decode(token['client_secret'],KEY.public_key(),algorithms=['ES256'],audience='https://appleid.apple.com')
 assert (secret['iss'],secret['sub'],secret['exp']-secret['iat'])==('TEAM123456','com.moiasa.speakrecall',300)
 assert jwt.get_unverified_header(token['client_secret'])['kid']=='KEY1234567'

@pytest.mark.parametrize('values,status,code',[({'sub':'someone-else'},409,'apple_account_mismatch'),({'aud':'other.app'},503,'apple_revoke_failed'),({'token':400},503,'apple_revoke_failed'),({'revoke':400},503,'apple_revoke_failed'),({'issued':{'id_token':'broken'}},503,'apple_revoke_failed'),({'issued':[]},503,'apple_revoke_failed')])
def test_a_refused_code_deletes_nothing_and_hides_details(monkeypatch,values,status,code):
 response,calls=run(monkeypatch,{'confirm':True,'apple_code':'code-test'},**values)
 assert (response.status_code,response.json()['detail']['code'])==(status,code)
 assert all(path!='delete' for path,_ in calls)
 assert ('/auth/revoke' in [path for path,_ in calls])==('revoke' in values)
 assert 'code-test' not in json.dumps(response.json()) and 'refresh-test' not in json.dumps(response.json())

def test_a_broken_key_is_reported_without_its_contents(monkeypatch):
 response,calls=run(monkeypatch,{'confirm':True,'apple_code':'code-test'},config=settings(apple_private_key='not-a-key'))
 assert response.status_code==503 and calls==[] and 'not-a-key' not in response.text

@pytest.mark.parametrize('body,values,apple',[({'confirm':True},{},'manual'),({'confirm':True,'apple_code':'c'},{'config':settings(apple_key_id='')},'manual'),({'confirm':True,'apple_code':'c'},{'linked':False},'none'),({'confirm':True},{'linked':False},'none')])
def test_deletion_is_never_blocked_when_the_link_cannot_be_ended_here(monkeypatch,body,values,apple):
 response,calls=run(monkeypatch,body,**values)
 assert response.json()=={'status':'deleted','apple':apple}
 assert [path for path,_ in calls]==['delete']


@pytest.mark.parametrize('answer,expected',[({'error':'invalid_grant'},'accepted'),({'error':'invalid_client'},'rejected'),({'error':'other'},'unknown'),([],'unknown'),(httpx.ConnectError('down'),'unknown')])
def test_the_key_check_reports_only_one_word(monkeypatch,caplog,answer,expected):
 import asyncio,logging
 from app.apple import check_key
 original=httpx.AsyncClient
 def handler(request):
  if isinstance(answer,Exception):raise answer
  assert request.url.path=='/auth/token'
  return httpx.Response(400,json=answer)
 monkeypatch.setattr('app.apple.httpx.AsyncClient',lambda **kwargs:original(transport=httpx.MockTransport(handler),**kwargs))
 with caplog.at_level(logging.INFO,logger='uvicorn.error'):assert asyncio.run(check_key(settings()))==expected
 assert [record.getMessage() for record in caplog.records]==[f'Sign in with Apple key: {expected}']

def test_an_unreadable_key_is_named_without_its_contents(caplog):
 import asyncio,logging
 from app.apple import check_key
 with caplog.at_level(logging.INFO,logger='uvicorn.error'):assert asyncio.run(check_key(settings(apple_private_key='not-a-key')))=='unreadable'
 assert 'not-a-key' not in caplog.text

def test_the_key_check_runs_at_start_only_with_a_key(monkeypatch):
 calls=[]
 async def check(value):calls.append(value.apple_key_id)
 monkeypatch.setattr('app.main.check_apple_key',check)
 for config in (settings(apple_key_id=''),settings()):
  with TestClient(create_app(config)) as client:assert client.get('/api/v1/health').status_code==200
 assert calls==['KEY1234567']
