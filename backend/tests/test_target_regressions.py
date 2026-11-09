import copy,json
from pathlib import Path
import pytest
from pydantic import ValidationError
from app.phrases import GeneratedMaterials
REPLAY=json.loads((Path(__file__).resolve().parents[2]/'scripts/evals/asa62_replay.json').read_text(encoding='utf-8'))
@pytest.mark.parametrize('row',[r for r in REPLAY if r['id'] in [3,5,17,23,28,29,30]],ids=lambda r:str(r['id']))
def test_seven_observed_natural_variations_pass(row):
 result=GeneratedMaterials.model_validate(row['materials'])
 assert len(result.variations)==5 and len(result.conversations)==2
 assert result.conversation_practice==result.conversations[0]
@pytest.mark.parametrize('row',REPLAY,ids=lambda r:str(r['id']))
def test_unrelated_reference_still_fails(row):
 value=copy.deepcopy(row['materials']);value['variations'][0]['reference']='Bananas grow in warm climates.'
 with pytest.raises(ValidationError):GeneratedMaterials.model_validate(value)
def test_conflicting_conversation_answer_is_never_silently_replaced():
 value=copy.deepcopy(REPLAY[-1]['materials']);value['conversation_practice']['reference']='An unrelated reply.'
 with pytest.raises(ValidationError):GeneratedMaterials.model_validate(value)

from app.target_matching import matches_target
MATRIX=json.loads((Path(__file__).resolve().parents[2]/'scripts/evals/asa62_target_cases.json').read_text(encoding='utf-8'))
@pytest.mark.parametrize('case',MATRIX)
def test_bounded_target_variants(case):
 assert matches_target(case['reference'],case['forms'],True)==case['expected']

def test_target_mismatch_reports_the_actual_question_path(monkeypatch):
 from tests.test_phrases import client_for
 from tests.test_flexible import completed_flexible
 value=copy.deepcopy(REPLAY[0]['materials']);value['variations'][2]['reference']='Bananas grow in warm climates.'
 response=client_for(monkeypatch,lambda request:completed_flexible(value)).post('/api/v1/phrases/materials',json={'japanese':REPLAY[0]['japanese'],'english':value['english']})
 assert response.status_code==502
 assert response.json()['detail']['reason']=='target_mismatch'
 issue=next(i for i in response.json()['detail']['issues'] if i['path']=='variations.2.reference')
 assert issue['type']=='target_mismatch' and issue['question_id']

def test_unavailable_usage_is_unknown_in_failure_logs(monkeypatch):
 from app import phrases
 from tests.test_phrases import client_for
 from tests.test_flexible import completed_flexible
 records=[];monkeypatch.setattr(phrases,'write_generation',records.append)
 value=copy.deepcopy(REPLAY[0]['materials']);value['variations'][0]['reference']='Unrelated content.'
 response=client_for(monkeypatch,lambda request:completed_flexible(value)).post('/api/v1/phrases/materials',json={'japanese':REPLAY[0]['japanese'],'english':value['english']})
 assert response.status_code==502
 assert records[0]['input_tokens'] is None and records[0]['output_tokens'] is None

ADDITIONAL=json.loads((Path(__file__).resolve().parents[2]/'scripts/evals/asa62_additional.json').read_text(encoding='utf-8'))
@pytest.mark.parametrize('case',ADDITIONAL,ids=lambda c:str(c['id']))
def test_new_live_variants_pass_but_genuinely_incoherent_grammar_fails(case):
 if case['expected']:GeneratedMaterials.model_validate(case['materials'])
 else:
  with pytest.raises(ValidationError) as result:GeneratedMaterials.model_validate(case['materials'])
  assert result.value.errors()[0]['loc']==('variations',0,'grammar')
