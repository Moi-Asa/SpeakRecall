"""Offline coverage and contract checks; never calls AI or Supabase."""
import hashlib,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from app.phrases import ConfirmedMaterials,GeneratedMaterials
from openai.lib._pydantic import to_strict_json_schema
from app.prompts import prompt_for
EVALS=ROOT/'scripts/evals'
def read(name):return json.loads((EVALS/name).read_text(encoding='utf-8'))
def main():
 cases=read('cases.json');fixtures=read('curated_v2.json');old=read('live_comparison.json');new=read('live_v11.json')
 assert len(cases)==20 and len({c['id'] for c in cases})==20
 assert {'never-mind','end-up','agree','figure-out','wish'}<={c['id'] for c in cases}
 for kind in ['reaction','pattern','vocabulary']:assert sum(c['materials']['practice_type']==kind for c in fixtures)>=3
 for c in fixtures:ConfirmedMaterials.model_validate(c['materials'])
 before={r['id']:r for r in old if r['operation']=='materials' and r['variant']=='baseline'}
 after={r['id']:r for r in new}
 for r in before.values():GeneratedMaterials.model_validate(r['result'])
 for r in after.values():
  assert r['status']=='succeeded' and r['calls']==1
  assert r['prompt_version']==prompt_for('materials')[0], 'Stored generation belongs to an older prompt version'
  assert r['schema_sha256']==hashlib.sha256(json.dumps(to_strict_json_schema(GeneratedMaterials),sort_keys=True).encode()).hexdigest(), 'Stored generation belongs to an older schema'
  m=ConfirmedMaterials.model_validate(r['result'])
  assert m.exerciseVersion==2 and len(m.variations)==5 and len(m.conversations)==2
  assert len({q.question_id for q in [*m.variations,*m.conversations]})==7
 versions={role:{'version':prompt_for(role)[0],'sha256':hashlib.sha256(prompt_for(role)[1].encode()).hexdigest()} for role in ['suggest','classify','materials']}
 rows=[{'id':c['id'],'kind':c['kind'],'matched_live_comparison':c['id'] in before and c['id'] in after,'curated_regression_fixture':any(f['id']==c['id'] for f in fixtures),'human_review':'feedback_received_revised_example_pending' if c['id']=='figure-out' else 'no_objection_on_two_representative_examples' if c['id'] in ['never-mind','end-up','agree','wish'] else 'pending'} for c in cases]
 result={'paid_calls':0,'corpus_size':len(cases),'matched_live_cases':len(before.keys()&after.keys()),'curated_fixture_cases':len(fixtures),'prompt_versions':versions,'coverage':rows,'limitations':['Contract validation does not establish semantic quality.','Cases without generated snapshots are coverage gaps, not passing quality results.','Human review is recorded separately in ASA61-review.md.']}
 (EVALS/'coverage.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
 print(json.dumps({k:v for k,v in result.items() if k not in ['coverage','limitations','prompt_versions']},ensure_ascii=False))
if __name__=='__main__':main()
