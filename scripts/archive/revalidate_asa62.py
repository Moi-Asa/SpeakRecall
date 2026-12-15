"""Offline deterministic replay; no AI or Supabase writes."""
import copy,json,sys
from pathlib import Path
from uuid import uuid5,NAMESPACE_URL
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'backend'))
from app.phrases import GeneratedMaterials
from app.diagnostics import validation_issues
from pydantic import ValidationError

def validate(material,case):
 value=copy.deepcopy(material)
 # Failed raw outputs do not yet have server IDs; stable IDs are only for this offline report.
 for category,items in [('application',value['variations']),('conversation',value['conversations'])]:
  for index,item in enumerate(items):
   if not item.get('question_id'):item['question_id']=str(uuid5(NAMESPACE_URL,f'asa62:{case}:{category}:{index}'))
 try:return GeneratedMaterials.model_validate(value).model_dump(mode='json',by_alias=True),[]
 except ValidationError as error:return None,validation_issues(error)

def main():
 replay=json.loads((ROOT/'scripts/evals/asa62_replay.json').read_text(encoding='utf-8'))
 original=[]
 for item in replay:
  material,issues=validate(item['materials'],item['id']);original.append({'id':item['id'],'before':item['previous_status'],'after':'succeeded' if material else 'failed','issues':issues})
 assert len(original)==30 and all(item['after']=='succeeded' for item in original)
 source=json.loads((ROOT/'exports/asa62-live-30-20261109/results.json').read_text(encoding='utf-8'))
 result=copy.deepcopy(source);checks=[]
 for item in result['cases']:
  item['api_status']=item['status']
  raw=item.get('materials') or next(s['rejected_output'] for s in item['stages'] if s['operation']=='materials')
  material,issues=validate(raw,item['id']);item['status']='succeeded' if material else 'failed'
  if material:item['materials']=material
  checks.append({'id':item['id'],'api_status':item['api_status'],'final_status':item['status'],'issues':issues})
 out=ROOT/'exports/asa62-revalidated-30-20261109';out.mkdir(parents=True,exist_ok=True)
 result['scope']='Final offline validation of the same 30 live generations. API status retained separately. No retries or additional paid calls.'
 (out/'results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
 (out/'revalidation.json').write_text(json.dumps({'original_replay':original,'new_live_revalidation':checks},ensure_ascii=False,indent=2),encoding='utf-8')
 lines=['# ASA-62 再検証結果','',f'元の保存済み30件：23→{sum(i["after"]=="succeeded" for i in original)}件通過。元の誤判定7件すべて解消。',f'新規実生成30件：初回API応答27件成功、最終ルールによる同一出力の再検証{sum(i["final_status"]=="succeeded" for i in checks)}件成功。追加の有料リトライなし。','', '| No. | 英文 | 初回API | 最終検証 |','|---:|---|---|---|']
 for item,check in zip(result['cases'],checks):lines.append(f'| {item["id"]} | {item.get("english","")} | {check["api_status"]} | {check["final_status"]} |')
 lines+=['','#22はvariations.0.grammarのprimary_skillが実際のラベルに存在せず、拒否を維持。最終再検証をAPI初回成功や再生成結果と混同しない。','']
 (out/'ASA62_再検証結果.md').write_text('\n'.join(lines),encoding='utf-8')
 print(json.dumps({'original':len(original),'original_passed':sum(i['after']=='succeeded' for i in original),'live_initial_passed':sum(i['api_status']=='succeeded' for i in checks),'live_final_passed':sum(i['final_status']=='succeeded' for i in checks)},ensure_ascii=False))
if __name__=='__main__':main()
