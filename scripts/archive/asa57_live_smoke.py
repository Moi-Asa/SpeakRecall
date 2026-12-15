"""Opt-in single paid synthetic generation; no Supabase/user-card writes."""
import argparse,asyncio,json,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'backend'))
from app.config import Settings
from app.phrases import MaterialsRequest,LearningChoice,generate_materials,ai_metrics
from fastapi import HTTPException
async def main():
 metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics);started=time.monotonic();record={}
 try:
  result=await generate_materials(MaterialsRequest(japanese='結局行かなかった',context='週末の出来事を友達に伝える',english='I ended up not going.',learning_choice=LearningChoice(practiceType='pattern',targetExpression='end up + -ing',replaceablePart='動名詞句')),Settings())
  questions=[*result.variations,*result.conversations]
  record={'status':'passed','variations':len(result.variations),'conversations':len(result.conversations),'unique_ids':len({q.question_id for q in questions}),'labeled_applications':sum(q.grammar is not None for q in result.variations),'tense_time':sorted({q.grammar.tense_time for q in result.variations}),'aspects':sorted({q.grammar.aspect for q in result.variations}),'polarities':sorted({q.grammar.polarity for q in result.variations}),'sentence_types':sorted({q.grammar.sentence_type for q in result.variations})}
 except HTTPException as error:record={'status':'failed','code':error.detail.get('code'),'reason':error.detail.get('reason')}
 finally:
  record.update(metrics);record.update(duration_ms=round((time.monotonic()-started)*1000),user_data_modified=False)
  ai_metrics.reset(token)
  directory=ROOT/'backend'/'logs';directory.mkdir(exist_ok=True)
  (directory/'asa57_live_smoke.json').write_text(json.dumps(record,indent=2),encoding='utf-8');print(json.dumps(record,indent=2))
 if record['status']!='passed':raise SystemExit(1)
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--run-paid-check',action='store_true');args=parser.parse_args()
 if not args.run_paid_check:raise SystemExit('Pass --run-paid-check for one paid provider call')
 asyncio.run(main())
