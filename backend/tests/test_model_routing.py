import asyncio
import json
from uuid import uuid4

import httpx
import pytest

from app.cloud import CloudUser,SupabaseGateway
from app.config import Settings
from app.phrases import MaterialsRequest,ClassifyRequest,ai_metrics
from tests.test_phrases import client_for,completed,SUGGESTION

PROPOSAL={'practiceType':'pattern','targetExpression':'Could you + verb?','replaceablePart':'依頼する動作','explanation':'依頼の内容を入れ替えます。','example':'Could you help me?'}
OPTIONS={'main':{'english':SUGGESTION['english'],'explanation':'丁寧な依頼です。'},'alternatives':[]}

@pytest.mark.parametrize('route,value,model',[
 ('suggest',OPTIONS,'gpt-6-luna'),('classify',PROPOSAL,'gpt-6-luna'),
 ('materials',SUGGESTION,'gpt-6.1-terra'),('generate',SUGGESTION,'gpt-6.1-terra'),
])
def test_exact_stage_model_effort_and_single_call(monkeypatch,route,value,model):
    requests=[]
    def handler(request):
        body=json.loads(request.content);requests.append(body)
        assert body['model']==model
        assert body['reasoning']=={'effort':'none'}
        assert body['store'] is False
        assert body['max_output_tokens']==3600
        assert body['text']['format']['strict'] is True
        if route in ('materials','generate'):
            properties=body['text']['format']['schema']['properties']
            assert properties['variations']['minItems']==properties['variations']['maxItems']==5
            assert properties['conversations']['minItems']==properties['conversations']['maxItems']==2
        response=json.loads(completed(value).content)
        response['usage']={'input_tokens':73,'output_tokens':101,'total_tokens':174}
        return httpx.Response(200,json=response)
    payload={'japanese':'聞き直したい','context':''}
    if route in ('classify','materials'):payload['english']=SUGGESTION['english']
    metrics={'calls':0,'input':0,'output':0};context=ai_metrics.set(metrics)
    try:response=client_for(monkeypatch,handler).post('/api/v1/phrases/'+route,json=payload)
    finally:ai_metrics.reset(context)
    assert response.status_code==200
    assert len(requests)==1
    assert metrics=={'calls':1,'input':73,'output':101,'cached':0,'model':model,'reasoning_effort':'none','usage_known':True,'prompt_version':{'suggest':'phrase_v8','classify':'classification_v2','materials':'exercise_v14','generate':'exercise_v14'}[route]}


def test_models_and_efforts_are_independently_configurable(monkeypatch):
    settings=Settings(_env_file=None,openai_expression_model='custom-expression',openai_materials_model='custom-materials',openai_expression_reasoning_effort='low',openai_materials_reasoning_effort='high')
    assert settings.ai_route(materials=False)==('custom-expression','low')
    assert settings.ai_route(materials=True)==('custom-materials','high')
    monkeypatch.setenv('OPENAI_MODEL','gpt-4o-mini')
    assert Settings(_env_file=None).ai_route(materials=True)==('gpt-6.1-terra','none')


def test_cache_key_changes_with_model_effort_and_operation(monkeypatch):
    hashes=[]
    async def rpc(self,name,body,user=None):hashes.append(body['p_hash']);return {'cached':False}
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    user=CloudUser(str(uuid4()),'token');job=uuid4()
    payload=MaterialsRequest(japanese='例',english='Example.')
    async def run():
        await SupabaseGateway(Settings(_env_file=None)).begin(user,job,'materials',payload)
        await SupabaseGateway(Settings(_env_file=None,openai_materials_model='different-model')).begin(user,job,'materials',payload)
        await SupabaseGateway(Settings(_env_file=None,openai_materials_reasoning_effort='low')).begin(user,job,'materials',payload)
        await SupabaseGateway(Settings(_env_file=None,ai_compact_materials=False)).begin(user,job,'materials',payload)
        await SupabaseGateway(Settings(_env_file=None)).begin(user,job,'materials',ClassifyRequest(japanese='例',english='Example.'))
    asyncio.run(run())
    assert len(set(hashes))==5
