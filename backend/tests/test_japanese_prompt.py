import json
from uuid import uuid4
import httpx,pytest
from pydantic import ValidationError
from app.japanese_prompt import EnglishPromptRequest,JapanesePromptResult,JAPANESE_PROMPT
from app.phrases import ai_metrics
from app.cloud import CloudUser,SupabaseGateway
from app.main import create_app
from fastapi.testclient import TestClient
from tests.test_cloud import config
from tests.test_phrases import client_for

def response(value):return httpx.Response(200,json={'id':'reverse','object':'response','created_at':0,'model':'gpt-6-luna','status':'completed','usage':{'input_tokens':450,'output_tokens':48,'total_tokens':498},'output':[{'id':'msg','type':'message','role':'assistant','status':'completed','content':[{'type':'output_text','text':json.dumps(value)}]}]})

@pytest.mark.parametrize('english',["I didn't use to drink coffee.",'OK','No way!','I visited 京都 yesterday.','Sorry. I can’t make it.'])
def test_english_preserved_as_input_no_english_output_or_suggest_call(monkeypatch,english):
    calls=[]
    def handler(request):
        body=json.loads(request.content);calls.append(body)
        assert json.loads(body['input'])['english']==english
        assert body['model']=='gpt-6-luna' and body['instructions']==JAPANESE_PROMPT
        assert set(body['text']['format']['schema']['properties'])=={'japanese','explanation'}
        return response({'japanese':'場面に合う気持ちを伝える。','explanation':'文脈を確認してから保存してください。'})
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics)
    try:r=client_for(monkeypatch,handler).post('/api/v1/phrases/japanese-prompt',json={'english':english})
    finally:ai_metrics.reset(token)
    assert r.status_code==200 and len(calls)==1
    assert 'english' not in r.json() and metrics['prompt_version']=='japanese_prompt_v1'

@pytest.mark.parametrize('value',['','日本語のみ','a'*501,'One\nTwo\nThree\nFour'])
def test_invalid_or_bulk_english_is_rejected(value):
    with pytest.raises(ValidationError):EnglishPromptRequest(english=value)

def test_invalid_or_answer_revealing_japanese_is_not_returned(monkeypatch):
    client=client_for(monkeypatch,lambda request:response({'japanese':'OKと返事する。','explanation':'了承です。'}))
    assert client.post('/api/v1/phrases/japanese-prompt',json={'english':'OK'}).status_code==502
    with pytest.raises(ValidationError):JapanesePromptResult(japanese='Answer in English.',explanation='bad')

def test_reverse_uses_existing_draft_accounting_no_saved_card_charge(monkeypatch):
    calls=[]
    async def user(self,request):return CloudUser(str(uuid4()),'user-jwt')
    async def begin(self,user,job,stage,payload,**kwargs):
        calls.append((stage,kwargs,payload.english));return str(uuid4()),{'cached':True,'result':{'japanese':'了解したと伝える。','explanation':'了承の意味です。'}}
    monkeypatch.setattr(SupabaseGateway,'user',user);monkeypatch.setattr(SupabaseGateway,'begin',begin)
    r=TestClient(create_app(config())).post('/api/v1/phrases/japanese-prompt',headers={'X-Generation-Id':str(uuid4())},json={'english':'OK'})
    assert r.status_code==200 and calls==[('suggest',{'draft':True},'OK')]
