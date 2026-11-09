import copy,json
from pathlib import Path
import httpx,pytest
from app.phrases import ConfirmedMaterials
from pydantic import ValidationError
from tests.test_phrases import client_for
FIXTURES=json.loads((Path(__file__).resolve().parents[2]/'scripts/evals/curated_v2.json').read_text(encoding='utf-8'))

def completed_flexible(value):
 value=copy.deepcopy(value)
 value['variations']=value['variations'][:4]
 return httpx.Response(200,json={"id":"synthetic","object":"response","created_at":0,"model":"gpt-6.1-terra","status":"completed","output":[{"type":"message","id":"msg","role":"assistant","content":[{"type":"output_text","text":json.dumps(value),"annotations":[]}]}]})

@pytest.mark.parametrize('case',FIXTURES,ids=[c['id'] for c in FIXTURES])
def test_flexible_pairs_generate_in_one_call_with_any_descriptive_classification(monkeypatch,case):
 value=copy.deepcopy(case['materials']);calls=[]
 def handler(request):
  body=json.loads(request.content);calls.append(body)
  assert body['model']=='gpt-6.1-terra'
  assert 'NEVER dictate exercise methods' in body['instructions']
  return completed_flexible(value)
 response=client_for(monkeypatch,handler).post('/api/v1/phrases/materials',json={'japanese':case['japanese'],'english':case['english']})
 assert response.status_code==200,response.text
 result=response.json();assert len(calls)==1
 assert [q['reference'] for q in result['variations']]==[q['reference'] for q in value['variations'][:4]]
 assert all(q['practiceMethods'] for q in result['variations']+result['conversations'])
 assert len({q['question_id'] for q in result['variations']+result['conversations']})==6
 assert result['conversation_practice']==result['conversations'][0]
 assert 'classification' not in result

@pytest.mark.parametrize('change',['duplicate','methods','target','leak','unknown'])
def test_flexible_invalid_output_rejected(change):
 value=copy.deepcopy(FIXTURES[0]['materials'])
 if change=='duplicate':value['variations'][1]['reference']=value['variations'][0]['reference']
 if change=='methods':value['variations'][0]['practiceMethods']=['context','context']
 if change=='target':value['variations'][1]['reference']='Did you hear what happened?'
 if change=='leak':value['variations'][0]['prompt']='Actually, never mind. と答える'
 if change=='unknown':value['variations'][0]['practiceMethods']=['invented']
 with pytest.raises(ValidationError):ConfirmedMaterials.model_validate(value)

def test_wrong_classification_does_not_force_exercise_method():
 value=copy.deepcopy(FIXTURES[3]['materials']);value['practice_type']='reaction'
 result=ConfirmedMaterials.model_validate(value)
 assert result.variations[0].reference=="I didn't end up going there."

def test_generation_logs_include_only_metadata(monkeypatch):
 from app import phrases
 records=[];monkeypatch.setattr(phrases,'write_generation',records.append)
 case=FIXTURES[0]
 response=client_for(monkeypatch,lambda request:completed_flexible(case['materials'])).post('/api/v1/phrases/materials',json={'japanese':case['japanese'],'english':case['english']})
 assert response.status_code==200
 assert len(records)==1 and records[0]['prompt_version']=='exercise_v12'
 assert records[0]['status']=='succeeded'
 assert case['english'] not in json.dumps(records) and case['japanese'] not in json.dumps(records)


def test_null_primary_skill_survives_http_serialization(monkeypatch):
 case=FIXTURES[3]
 response=client_for(monkeypatch,lambda request:completed_flexible(case['materials'])).post('/api/v1/phrases/materials',json={'japanese':case['japanese'],'english':case['english']})
 assert response.status_code==200
 label=response.json()['variations'][1]['grammar']
 assert len(label)==6 and 'primary_skill' in label and label['primary_skill'] is None


def test_original_with_followup_is_labeled_expansion_without_extra_ai():
 value=copy.deepcopy(FIXTURES[0]['materials'])
 value['variations'][1]['practiceMethods']=['context']
 value['conversations'][0]['practiceMethods']=['context']
 value['conversation_practice']=copy.deepcopy(value['conversations'][0])
 result=ConfirmedMaterials.model_validate(value)
 assert 'expansion' in result.variations[1].practiceMethods
 assert result.conversation_practice==result.conversations[0]
 assert 'expansion' in result.conversation_practice.practiceMethods
