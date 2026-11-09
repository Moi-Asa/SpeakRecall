import copy
import json
from pathlib import Path

import httpx
import pytest
from pydantic import ValidationError, Field

from app.phrases import CompactGeneratedMaterials, CompactQuestion, CurrentGeneratedMaterials, GeneratedVariation, ConfirmedMaterials, MaterialsRequest, ai_metrics
from tests.test_phrases import client_for

FIXTURES=json.loads((Path(__file__).resolve().parents[2]/'scripts/evals/curated_v2.json').read_text(encoding='utf-8'))
LIVE_REGRESSIONS=json.loads((Path(__file__).resolve().parents[2]/'scripts/evals/compact_materials_regressions.json').read_text(encoding='utf-8'))

def compact_from(material):
    def question(item,conversation=False):
        fields=['prompt','reference','practiceMethods','grammar']+(['context','partner'] if conversation else [])
        return {key:copy.deepcopy(item.get(key)) for key in fields}
    return {'practiceType':material.get('practiceType',material.get('practice_type')),
        'targetExpression':material.get('targetExpression',material.get('target_structure')),
        'target_forms':material['target_forms'],'explanation':material['explanation'],
        'sentence_prompt':material['sentence_practice']['prompt'],
        'variations':[question(item) for item in material['variations']],
        'conversations':[question(item,True) for item in material['conversations']]}

def response(value):
    return httpx.Response(200,json={'id':'resp_compact','object':'response','created_at':0,'model':'gpt-6.1-terra','status':'completed',
        'usage':{'input_tokens':1000,'output_tokens':600,'total_tokens':1600},
        'output':[{'id':'msg_test','role':'assistant','status':'completed','type':'message','content':[{'type':'output_text','text':json.dumps(value)}]}]})

@pytest.mark.parametrize('fixture',FIXTURES,ids=lambda fixture:fixture['id'])
def test_expand_preserves_question_content_tags_and_unique_server_ids(fixture):
    material=fixture['materials'];wire=compact_from(material)
    payload=MaterialsRequest(japanese=fixture['japanese'],english=material['english'])
    result=CompactGeneratedMaterials.model_validate(wire).expand(payload)
    assert result.english==payload.english==result.sentence_practice.reference
    assert result.sentence_practice.prompt==wire['sentence_prompt']
    assert result.conversation_practice==result.conversations[0]
    assert len(result.variations)==5 and len(result.conversations)==2
    questions=[*result.variations,*result.conversations]
    assert len({q.question_id for q in questions})==7
    for question,original in zip(questions,[*wire['variations'],*wire['conversations']]):
        assert question.prompt==original['prompt'] and question.reference==original['reference']
        assert question.model_dump()['grammar']==original['grammar']
    assert all(q.structure==result.target_structure and q.category=='application' for q in result.variations)
    ConfirmedMaterials.model_validate(result.model_dump(by_alias=True))

def test_schema_omits_duplicates_but_retains_semantic_metadata():
    schema=CompactGeneratedMaterials.model_json_schema()
    assert not {'english','exerciseVersion','sentence_practice','conversation_practice'}&schema['properties'].keys()
    question=schema['$defs']['CompactQuestion']['properties']
    assert not {'structure','category','question_id'}&question.keys()
    assert {'prompt','reference','grammar','practiceMethods'}==question.keys()
    assert schema['properties']['variations']['minItems']==schema['properties']['variations']['maxItems']==5
    assert schema['properties']['conversations']['minItems']==schema['properties']['conversations']['maxItems']==2

def test_compact_api_returns_existing_contract_in_one_call_with_actual_usage(monkeypatch):
    fixture=FIXTURES[0];wire=compact_from(fixture['materials']);calls=[];records=[]
    def handler(request):
        body=json.loads(request.content);calls.append(body)
        assert body['model']=='gpt-6.1-terra' and body['reasoning']=={'effort':'none'}
        assert body['store'] is False and body['text']['format']['strict'] is True
        assert body['text']['format']['name']=='CompactGeneratedMaterials'
        return response(wire)
    monkeypatch.setattr('app.phrases.write_generation',records.append)
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics)
    try:
        result=client_for(monkeypatch,handler,ai_compact_materials=True).post('/api/v1/phrases/materials',json={'japanese':fixture['japanese'],'english':fixture['materials']['english']})
    finally:ai_metrics.reset(token)
    assert result.status_code==200 and len(calls)==1
    canonical=ConfirmedMaterials.model_validate(result.json())
    assert canonical.conversation_practice==canonical.conversations[0]
    assert metrics['input']==1000 and metrics['output']==600
    assert metrics['prompt_version']==records[0]['prompt_version']=='exercise_v15_compact'
    assert 'sentence_prompt' not in result.json()

@pytest.mark.parametrize('problem',['duplicate','target','extra_english','long_prompt'])
def test_compact_rejects_bad_materials_without_retries(monkeypatch,problem):
    fixture=FIXTURES[0];wire=compact_from(fixture['materials']);calls=[]
    if problem=='duplicate':wire['variations'][1]['reference']=wire['variations'][0]['reference']
    elif problem=='target':wire['variations'][0]['reference']='Bananas grow in warm climates.'
    elif problem=='extra_english':wire['english']='A silently changed expression.'
    else:wire['sentence_prompt']='あ'*101
    def handler(request):calls.append(request);return response(wire)
    result=client_for(monkeypatch,handler,ai_compact_materials=True).post('/api/v1/phrases/materials',json={'japanese':fixture['japanese'],'english':fixture['materials']['english']})
    assert result.status_code==502 and len(calls)==1
    assert result.json()['detail']['code']=='invalid_materials'
    assert 'Bananas' not in result.text

def test_restored_original_does_not_change_exact_spelling():
    fixture=FIXTURES[0];wire=compact_from(fixture['materials'])
    assert 'english' not in wire
    with pytest.raises(ValidationError):CompactGeneratedMaterials.model_validate({**wire,'english':'Changed!'})


def test_default_keeps_terra_and_uses_compact_contract():
    from app.config import Settings
    settings=Settings(_env_file=None)
    assert settings.ai_compact_materials is True
    assert settings.ai_route(materials=True)==('gpt-6.1-terra','none')


@pytest.mark.parametrize('row',LIVE_REGRESSIONS,ids=lambda row:row['id'])
def test_actual_generated_regressions_remain_accepted_or_rejected(row,monkeypatch):
    # Replay the frozen four-question wire schema without rewriting historical output.
    class HistoricalCompact(CompactGeneratedMaterials):
        variations: list[CompactQuestion] = Field(min_length=4,max_length=4)
    class HistoricalMaterials(CurrentGeneratedMaterials):
        variations: list[GeneratedVariation] = Field(min_length=4,max_length=4)
    monkeypatch.setattr('app.phrases.CurrentGeneratedMaterials',HistoricalMaterials)
    def validate():return HistoricalCompact.model_validate(row['wire']).expand(MaterialsRequest(japanese=row['japanese'],english=row['english']))
    if row['expected_validation']:
        material=validate()
        ConfirmedMaterials.model_validate(material.model_dump(by_alias=True))
    else:
        with pytest.raises(ValidationError):validate()
