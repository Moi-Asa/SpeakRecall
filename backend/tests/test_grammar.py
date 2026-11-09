import copy
import json
import httpx
import pytest
from pydantic import ValidationError
from app.grammar import GrammarLabel
from tests.test_phrases import client_for,completed,SUGGESTION

NA={'tense_time':'not_applicable','aspect':'not_applicable','polarity':'negative','sentence_type':'other','structures':[],'primary_skill':None}
BASE={'tense_time':'past','aspect':'simple','polarity':'affirmative','sentence_type':'statement','structures':['gerund'],'primary_skill':'past'}
@pytest.mark.parametrize('kind',['pattern','vocabulary','reaction'])
def test_grammar_question_pairs_and_unique_ids_in_one_provider_request(monkeypatch,kind):
 value=copy.deepcopy(SUGGESTION)
 english={'pattern':'I ended up not going.','vocabulary':'I was reluctant to go.','reaction':'No way!'}[kind]
 target={'pattern':'end up + -ing','vocabulary':'reluctant','reaction':english}[kind]
 references={'pattern':['I ended up buying it.',"I didn't end up going there.","I'll probably end up working late.","I've ended up doing everything myself.",'What did you end up buying?'],'vocabulary':['She is reluctant to answer.','He was not reluctant to leave.','Will you be reluctant to ask?','I have been reluctant to speak.','Why are they reluctant to help?'],'reaction':[english]*5}[kind]
 labels=[BASE,{**BASE,'polarity':'negative','primary_skill':'negative'},{**BASE,'tense_time':'future_reference','structures':['modal','gerund'],'primary_skill':'future_reference'},{**BASE,'tense_time':'present','aspect':'perfect','structures':['past_participle','gerund'],'primary_skill':'perfect'},{**BASE,'sentence_type':'question','primary_skill':'question'}]
 if kind=='vocabulary':
  labels[0]={**labels[0],'tense_time':'present','structures':['infinitive'],'primary_skill':'present'}
  labels[1]={**labels[1],'structures':['infinitive']}
  labels[2]={**labels[2],'sentence_type':'question','structures':['modal','infinitive']}
  labels[3]={**labels[3],'structures':['past_participle','infinitive']}
  labels[4]={**labels[4],'tense_time':'present','structures':['infinitive']}
 value.update(english=english,practice_type=kind,target_structure=target,target_forms=[] if kind=='reaction' else ['ended up','end up'] if kind=='pattern' else ['reluctant'])
 value['sentence_practice']['reference']=english
 value['variations']=[{'prompt':f'自然な場面{i}で返答する','reference':reference,'structure':target,'category':'application','grammar':NA if kind=='reaction' else labels[i]} for i,reference in enumerate(references)]
 for item in value['conversations']:item.update(category='conversation',grammar=NA if kind=='reaction' else BASE,reference=references[0])
 value['conversation_practice']=copy.deepcopy(value['conversations'][0])
 calls=[]
 def handler(request):
  body=json.loads(request.content);calls.append(body)
  assert body['model']=='gpt-6.1-terra';assert body['reasoning']=={'effort':'none'}
  assert 'simple past ended= past/simple' in body['instructions']
  assert 'question_id' not in body['text']['format']['schema']['$defs']['GeneratedVariation']['properties']
  return completed(value)
 response=client_for(monkeypatch,handler).post('/api/v1/phrases/materials',json={'japanese':'元の表現','english':english})
 assert response.status_code==200,response.text
 data=response.json();questions=data['variations']+data['conversations']
 assert len(calls)==1;assert len({q['question_id'] for q in questions})==6
 assert [q['reference'] for q in data['variations']]==references[:4]
 assert data['conversation_practice']==data['conversations'][0]
 assert all(q['category']=='application' for q in data['variations'])
 if kind=='pattern':
  assert data['variations'][0]['grammar']['tense_time']=='past'
  assert 'past_participle' not in data['variations'][0]['grammar']['structures']
  assert data['variations'][3]['grammar']['aspect']=='perfect'

@pytest.mark.parametrize('change',[{'tense_time':'past_participle'},{'aspect':'past'},{'structures':['gerund','gerund']},{'primary_skill':'perfect'}])
def test_invalid_axes_and_unmatched_primary_skill_rejected(change):
 with pytest.raises(ValidationError):GrammarLabel.model_validate({**BASE,**change})

def test_missing_generated_labels_fail_without_silently_filling_them(monkeypatch):
 def handler(request):
  response=completed();body=response.json();value=json.loads(body['output'][0]['content'][0]['text'])
  value['variations'][0].pop('grammar')
  body['output'][0]['content'][0]['text']=json.dumps(value)
  return httpx.Response(200,json=body)
 response=client_for(monkeypatch,handler).post('/api/v1/phrases/materials',json={'japanese':'依頼する','english':SUGGESTION['english']})
 assert response.status_code==502;assert response.json()['detail']['code']=='invalid_materials'
