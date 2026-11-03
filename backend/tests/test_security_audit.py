from uuid import uuid4
import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from app.cloud import CloudUser,SupabaseGateway
from app.config import Settings
from app.main import create_app
from tests.test_cloud import config

@pytest.mark.parametrize('endpoint,payload',[
 ('suggest',{'japanese':'audit'}),('generate',{'japanese':'audit'}),
 ('materials',{'japanese':'audit','english':'Answer.'}),('classify',{'japanese':'audit','english':'Answer.'})])
def test_all_ai_routes_reject_anonymous_before_provider(monkeypatch,endpoint,payload):
 async def forbidden(*args,**kwargs):raise AssertionError('unauthenticated request reached provider')
 for name in ('suggest_expressions','generate_suggestion','generate_materials','classify_expression'):
  monkeypatch.setattr('app.main.'+name,forbidden)
 assert TestClient(create_app(config())).post('/api/v1/phrases/'+endpoint,json=payload).status_code==401

@pytest.mark.parametrize('token',['forged','expired'])
def test_supabase_rejection_of_token_blocks_database_access(monkeypatch,token):
 original=httpx.AsyncClient
 def handler(request):
  assert request.url.path=='/auth/v1/user'
  assert request.headers['Authorization']=='Bearer '+token
  return httpx.Response(401,json={'message':'private-detail'})
 monkeypatch.setattr('app.cloud.httpx.AsyncClient',lambda **kwargs:original(transport=httpx.MockTransport(handler),**kwargs))
 response=TestClient(create_app(config())).get('/api/v1/cards',headers={'Authorization':'Bearer '+token})
 assert response.status_code==401
 assert 'private-detail' not in response.text

def test_foreign_user_id_query_is_not_used_and_ownership_body_is_rejected(monkeypatch):
 own=str(uuid4());other=str(uuid4());calls=[]
 async def user(self,request):return CloudUser(own,'own-jwt')
 async def rest(self,method,path,**kwargs):calls.append((path,kwargs));return []
 monkeypatch.setattr(SupabaseGateway,'user',user);monkeypatch.setattr(SupabaseGateway,'rest',rest)
 client=TestClient(create_app(config()))
 assert client.get('/api/v1/cards?user_id='+other).status_code==200
 assert other not in calls[0][0]
 assert calls[0][1]['user'].token=='own-jwt'
 assert client.patch('/api/v1/cards/'+str(uuid4()),json={'japanese':'audit','english':'Answer.','user_id':other}).status_code==422
 assert client.delete('/api/v1/cards/'+str(uuid4())).status_code==404
 assert calls[-1][1]['user'].token=='own-jwt'

def test_configuration_errors_do_not_print_secret_environment_values():
 secret='private-secret-that-must-not-appear'
 with pytest.raises(ValidationError) as captured:
  Settings(_env_file=None,environment='production',supabase_service_role_key=secret,openai_api_key=secret)
 assert secret not in str(captured.value)
