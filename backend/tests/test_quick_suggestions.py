import copy,json
from pathlib import Path
import httpx,pytest
from pydantic import ValidationError
from app.config import Settings
from app.phrases import ExpressionSuggestions,CompactGeneratedMaterials,MaterialsRequest,ai_metrics
from app.suggestions import QuickSuggestions,QUICK_SUGGESTION_PROMPT
from tests.test_phrases import client_for
from tests.test_compact_materials import compact_from

RESULT={'main':{'english':'I think it was Monday.','explanation':'確信がない記憶を伝える表現です。'},'alternatives':[]}
def response(value):return httpx.Response(200,json={'id':'quick','object':'response','created_at':0,'model':'gpt-6-luna','status':'completed','usage':{'input_tokens':394,'output_tokens':55,'total_tokens':449},'output':[{'id':'msg','type':'message','role':'assistant','status':'completed','content':[{'type':'output_text','text':json.dumps(value)}]}]})

def test_default_uses_measured_quick_profile_without_changing_model():
    settings=Settings(_env_file=None)
    assert settings.quick_suggestions is True
    assert settings.ai_route(materials=False)==('gpt-6-luna','none')

def test_quick_suggest_returns_backward_compatible_options_in_one_call(monkeypatch):
    calls=[]
    def handler(request):
        body=json.loads(request.content);calls.append(body)
        assert body['instructions']==QUICK_SUGGESTION_PROMPT
        assert body['text']['format']['name']=='QuickSuggestions'
        assert body['model']=='gpt-6-luna' and body['reasoning']=={'effort':'none'} and body['store'] is False
        props=body['text']['format']['schema']['$defs']['QuickOption']['properties']
        assert set(props)=={'english','explanation'}
        return response(RESULT)
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics)
    try:r=client_for(monkeypatch,handler,quick_suggestions=True).post('/api/v1/phrases/suggest',json={'japanese':'月曜日だった気がする','context':''})
    finally:ai_metrics.reset(token)
    assert r.status_code==200 and len(calls)==1
    assert ExpressionSuggestions.model_validate(r.json()).main.english==RESULT['main']['english']
    assert metrics['prompt_version']=='phrase_v9_quick' and metrics['output']==55

def test_quick_schema_caps_optional_alternatives_and_duplicate_options():
    value=copy.deepcopy(RESULT);value['alternatives']=[value['main']]*2
    with pytest.raises(ValidationError):QuickSuggestions.model_validate(value)
    value['alternatives']=value['alternatives'][:1]
    with pytest.raises(ValidationError):ExpressionSuggestions.model_validate(QuickSuggestions.model_validate(value).model_dump())
    value['alternatives']=[];value['main']['insight']={}
    with pytest.raises(ValidationError):QuickSuggestions.model_validate(value)

def test_selected_expression_insight_is_deferred_without_changing_seven_tasks():
    fixture=json.loads((Path(__file__).resolve().parents[2]/'scripts/evals/curated_v2.json').read_text(encoding='utf-8'))[0]
    wire=compact_from(fixture['materials'])
    plain=CompactGeneratedMaterials.model_validate(wire).expand(MaterialsRequest(japanese=fixture['japanese'],english=fixture['english']))
    wire['insight']={'keyExpression':'never mind','coreImage':'今の話や依頼を取り下げる表現です。','usageNote':'親しい相手との会話で使えます。','example':None}
    result=CompactGeneratedMaterials.model_validate(wire).expand(MaterialsRequest(japanese=fixture['japanese'],english=fixture['english']))
    assert result.expressionInsight.english==fixture['english']
    assert result.expressionInsight.coreImage==wire['insight']['coreImage']
    assert [(q.prompt,q.reference,q.grammar) for q in result.variations]==[(q.prompt,q.reference,q.grammar) for q in plain.variations]
    assert len(result.variations)==5 and len(result.conversations)==2
    wire['insight']={'bad':'optional metadata must not reject otherwise usable tasks'}
    assert CompactGeneratedMaterials.model_validate(wire).insight is None

def test_benchmark_profile_remains_exactly_the_adopted_prompt():
    import importlib.util
    path=Path(__file__).resolve().parents[2]/'scripts/suggest_profiles.py'
    spec=importlib.util.spec_from_file_location('frozen_suggest_profiles',path);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    assert module.QUICK==QUICK_SUGGESTION_PROMPT
    assert module.QuickSuggestions.model_json_schema()==QuickSuggestions.model_json_schema()
