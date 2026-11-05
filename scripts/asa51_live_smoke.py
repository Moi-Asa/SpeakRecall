"""Opt-in: exactly two small paid provider calls, no user cards or Supabase writes."""
import argparse
import asyncio
import json
from pathlib import Path
import sys
import time

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from fastapi import HTTPException
from app.config import Settings
from app.phrases import ClassifyRequest,MaterialsRequest,LearningChoice,classify_expression,generate_materials,ai_metrics

async def run():
    settings=Settings()
    if not settings.openai_api_key.get_secret_value():raise SystemExit('OPENAI_API_KEY is not configured')
    records=[]
    async def call(stage,payload,provider):
        metrics={'calls':0,'input':0,'output':0};context=ai_metrics.set(metrics);started=time.monotonic()
        record={'stage':stage}
        try:
            result=await provider(payload,settings)
            record['status']='passed'
            if stage=='classify':
                record.update(practice_type=result.practiceType,slot_present=bool(result.replaceablePart),example_present=bool(result.example))
                if result.practiceType!='pattern' or not result.replaceablePart:raise ValueError('proposal quality gate')
            else:record.update(practice_type=result.practice_type,variations=len(result.variations),conversations=len(result.conversations),confirmed_english_preserved=result.english==payload.english)
            return result
        except HTTPException as error:
            record.update(status='failed',code=error.detail.get('code'),reason=error.detail.get('reason'))
            return None
        except ValueError:
            record.update(status='failed',code='smoke_quality_gate');return None
        finally:
            record.update(metrics);record['duration_ms']=round((time.monotonic()-started)*1000);records.append(record);ai_metrics.reset(context)
    proposal=await call('classify',ClassifyRequest(japanese='結局行かなかった',context='週末の出来事を友達に伝える',english='I ended up not going.'),classify_expression)
    if proposal:
        choice=LearningChoice(practiceType=proposal.practiceType,targetExpression=proposal.targetExpression,replaceablePart=proposal.replaceablePart)
        await call('materials',MaterialsRequest(japanese='結局行かなかった',context='週末の出来事を友達に伝える',english='I ended up not going.',learning_choice=choice),generate_materials)
    result={'paid_calls':sum(item['calls'] for item in records),'records':records,'user_data_modified':False,'comparison_with_other_efforts':'not_run'}
    directory=ROOT/'backend'/'logs';directory.mkdir(exist_ok=True)
    (directory/'asa51_live_smoke.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
    print(json.dumps(result,indent=2))
    if len(records)!=2 or any(item['status']!='passed' for item in records):raise SystemExit(1)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--run-paid-check',action='store_true');args=parser.parse_args()
    if not args.run_paid_check:raise SystemExit('Pass --run-paid-check to authorize up to two paid calls')
    asyncio.run(run())
