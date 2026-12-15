"""Opt-in paired synthetic prompt checks. No Supabase writes or learner inputs."""
import argparse,asyncio,json,sys,time,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'backend'))
from openai import AsyncOpenAI
from openai.lib._pydantic import to_strict_json_schema
from app.config import Settings
from app.phrases import MaterialsRequest,LearningChoice,CurrentGeneratedMaterials,ConfirmedMaterials,ExpressionSuggestions,ai_metrics,generate_materials,suggest_expressions,GenerateRequest
from app.prompts import prompt_for
from fastapi import HTTPException

async def run(args):
 settings=Settings(_env_file=ROOT/'backend'/'.env')
 baseline=json.loads((ROOT/'scripts/evals/baseline_v7.json').read_text(encoding='utf-8'))
 cases=json.loads((ROOT/'scripts/evals/cases.json').read_text(encoding='utf-8'))
 out=ROOT/'scripts/evals'/args.output
 records=json.loads(out.read_text(encoding='utf-8')) if out.exists() else []
 selected=[c for c in cases if c['id'] in args.cases.split(',')]
 for c in selected:
  operations=['materials']+(['suggest'] if args.suggest else [])
  for operation in operations:
   for variant in args.variants.split(','):
    if any(r['id']==c['id'] and r['operation']==operation and r['variant']==variant for r in records):continue
    payload=MaterialsRequest(japanese=c['japanese'],context=c['context'],english=c['english'],learning_choice=LearningChoice(practiceType=c['kind'],targetExpression=c['target'],replaceablePart='動作や内容' if c['kind']=='pattern' else '')) if operation=='materials' else GenerateRequest(japanese=c['japanese'],context=c['context'])
    model,effort=settings.ai_route(materials=operation=='materials')
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics);started=time.monotonic()
    schema=baseline[operation+'_schema'] if variant=='baseline' else to_strict_json_schema(CurrentGeneratedMaterials if operation=='materials' else ExpressionSuggestions)
    record={'schema_sha256':hashlib.sha256(json.dumps(schema,sort_keys=True).encode()).hexdigest(),'id':c['id'],'operation':operation,'variant':variant,'model':model,'reasoning_effort':effort,'prompt_version':baseline['version'] if variant=='baseline' else prompt_for(operation)[0]}
    try:
     if variant=='baseline':
      async with AsyncOpenAI(api_key=settings.openai_api_key.get_secret_value(),timeout=settings.ai_timeout_seconds,max_retries=0) as client:
       response=await client.responses.create(model=model,reasoning={'effort':effort},store=False,max_output_tokens=3600,instructions=baseline[operation],input=json.dumps(payload.model_dump(),ensure_ascii=False),text={'format':{'type':'json_schema','name':'Baseline','strict':True,'schema':baseline[operation+'_schema']}})
       metrics.update(calls=1,input=response.usage.input_tokens,output=response.usage.output_tokens)
       if response.status!='completed':raise ValueError('incomplete')
       value=json.loads(response.output_text)
     else:
      value=(await (generate_materials(payload,settings) if operation=='materials' else suggest_expressions(payload,settings))).model_dump(mode='json',by_alias=True)
     record.update(status='succeeded',result=value)
    except HTTPException as error:record.update(status='failed',code=error.detail.get('code'),reason=error.detail.get('reason'))
    except Exception as error:record.update(status='failed',code=type(error).__name__)
    finally:ai_metrics.reset(token)
    record.update(input_tokens=metrics['input'],output_tokens=metrics['output'],duration_ms=round((time.monotonic()-started)*1000),calls=metrics['calls'])
    # Standard, uncached list-price estimate; not an invoice or account spend report.
    factor=1 if operation=='materials' else .1
    record['estimated_usd_uncached']=round((metrics['input']*factor+metrics['output']*factor*5)/1000000,8)
    records.append(record);out.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({key:value for key,value in record.items() if key!='result'},ensure_ascii=False),flush=True)
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--run-paid-check',action='store_true');parser.add_argument('--cases',default='never-mind,end-up,reluctant');parser.add_argument('--variants',default='baseline,current');parser.add_argument('--suggest',action='store_true');parser.add_argument('--output',default='live_comparison.json');args=parser.parse_args()
 if not args.run_paid_check:raise SystemExit('Pass --run-paid-check for synthetic paid calls')
 asyncio.run(run(args))
