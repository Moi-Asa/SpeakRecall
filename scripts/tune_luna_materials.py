"""Opt-in prompt experiments in a separate process; no production configuration edits."""
import argparse
import asyncio
import contextvars
import hashlib
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
import compare_material_cost as base
from luna_prompt_profiles import PROFILES
from app import phrases
from app.config import Settings
from app.phrases import MaterialsRequest, ai_metrics
from fastapi import HTTPException

ACTIVE=contextvars.ContextVar('experimental_prompt',default=None)
ORIGINAL=phrases.prompt_for
PILOT={4,5,7,9,11,12,13,15,20,22,26,30}

def experimental_prompt(operation):
    profile=ACTIVE.get()
    return (profile['version'],profile['prompt']) if profile and operation=='compact_materials' else ORIGINAL(operation)

def sha(value):return hashlib.sha256(value).hexdigest()

def atomic_json(path,value):
    temporary=path.with_suffix('.tmp')
    temporary.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');temporary.replace(path)

def validate_rows(rows,lookup):
    for row in rows:
        if row['id'] not in lookup or row.get('profile') not in PROFILES:raise ValueError('Unknown stored experiment row')
        profile=PROFILES[row['profile']]
        if any(row[key]!=lookup[row['id']][key] for key in ['japanese','context','english']):raise ValueError('Stored inputs changed')
        if row['prompt_sha256']!=sha(profile['prompt'].encode()):raise ValueError('Prompt changed under an existing name; create a new profile')
        if any(row.get(key)!=profile[field] for key,field in [('model','model'),('effort','effort'),('prompt_version','version')]):raise ValueError('Model/settings changed under an existing profile')

def reserved_cost(rows):
    # A timed-out request can still have incurred cost even when usage was not returned.
    return sum(row['cost_usd'] if row.get('cost_usd') is not None else .03 for row in rows)

async def run(args):
    if not re.fullmatch(r'[A-Za-z0-9-]+',args.name):raise SystemExit('Invalid experiment name')
    if args.max_usd<=0:raise SystemExit('Cost guard must be positive')
    names=args.profiles.split(',')
    if any(name not in PROFILES for name in names):raise SystemExit('Unknown prompt profile')
    source=ROOT/'scripts/evals/luna_tuning_inputs.json'
    corpus=json.loads(source.read_text(encoding='utf-8'));lookup={row['id']:row for row in corpus}
    selected=corpus if args.cases=='all' else [row for row in corpus if row['id'] in PILOT] if args.cases=='pilot' else [row for row in corpus if row['split']==args.cases]
    if not selected:raise SystemExit('No cases selected')
    directory=ROOT/'exports'/args.name;directory.mkdir(parents=True,exist_ok=True)
    output=directory/'results.json'
    manifest={'inputs_sha256':sha(source.read_bytes()),'validation_sha256':sha(b''.join((ROOT/path).read_bytes() for path in ['backend/app/phrases.py','backend/app/target_matching.py','backend/app/grammar.py']))}
    manifest_path=directory/'experiment.json'
    if manifest_path.exists() and json.loads(manifest_path.read_text(encoding='utf-8'))!=manifest:raise SystemExit('Inputs/validation changed; start a new experiment')
    atomic_json(manifest_path,manifest)
    rows=json.loads(output.read_text(encoding='utf-8'))['cases'] if output.exists() else []
    validate_rows(rows,lookup)
    settings=Settings(_env_file=ROOT/'backend/.env')
    if not settings.openai_api_key.get_secret_value():raise SystemExit('API key is not configured')
    phrases.AsyncOpenAI=base.client_factory
    phrases.prompt_for=experimental_prompt
    semaphore=asyncio.Semaphore(3)

    def save():
        variants={row['variant']:(row['model'],True) for row in rows}
        base.VARIANTS=variants
        ordered=sorted(rows,key=lambda row:(row['id'],row['profile'],row['trial']))
        data={'at':datetime.now(timezone.utc).isoformat(),**manifest,'scope':'Synthetic inputs only. Frozen validation. One call per attempt; no retries, auth/quota requests or card writes. Development tuning and fresh holdout separated. Standard uncached price estimate at 160 JPY/USD.',
            'summary':base.summarize(ordered),'cases':ordered}
        atomic_json(output,data)
        (directory/'review.md').write_text(base.review_markdown(ordered),encoding='utf-8')
        atomic_json(directory/'prompts.json',PROFILES)

    async def one(case,name,trial):
        if any(row['id']==case['id'] and row['profile']==name and row['trial']==trial for row in rows):return
        async with semaphore:
            if reserved_cost(rows)+.18>args.max_usd:raise RuntimeError('Experiment cost guard reached')
            profile=PROFILES[name]
            configured=settings.model_copy(update={'openai_materials_model':profile['model'],'openai_materials_reasoning_effort':profile['effort'],'ai_compact_materials':True})
            row={key:case[key] for key in ('id','japanese','context','english','split')}
            row.update(profile=name,variant=f'{name}_r{trial}',trial=trial,model=profile['model'],prompt_version=profile['version'],prompt_sha256=sha(profile['prompt'].encode()),effort=profile['effort'])
            raw={};capture_token=base.CAPTURE.set(raw);metrics={'calls':0,'input':0,'output':0};metric_token=ai_metrics.set(metrics);prompt_token=ACTIVE.set(profile);started=time.monotonic()
            try:
                material=await phrases.generate_materials(MaterialsRequest(japanese=case['japanese'],context=case['context'],english=case['english']),configured)
                row.update(status='succeeded',materials=material.model_dump(mode='json',by_alias=True))
            except HTTPException as error:row.update(status='failed',code=error.detail.get('code'),reason=error.detail.get('reason'),issues=error.detail.get('issues',[]))
            except Exception as error:row.update(status='failed',code=type(error).__name__)
            finally:
                usage=raw.get('usage')
                row.update(duration_ms=round((time.monotonic()-started)*1000),calls=metrics['calls'],input_tokens=usage.get('input_tokens') if usage else None,output_tokens=usage.get('output_tokens') if usage else None,cost_usd=base.cost(profile['model'],usage))
                if raw.get('provider_output') is not None:row['provider_output']=raw['provider_output']
                base.CAPTURE.reset(capture_token);ai_metrics.reset(metric_token);ACTIVE.reset(prompt_token);rows.append(row);save()
            print(json.dumps({key:row.get(key) for key in ['id','split','profile','trial','status','reason','input_tokens','output_tokens','duration_ms']},ensure_ascii=False),flush=True)
    await asyncio.gather(*(one(case,name,trial) for case in selected for name in names for trial in range(1,args.repeat+1)))
    save()
    print(json.dumps(base.summarize(rows),ensure_ascii=False,indent=2),flush=True)
    print('Results: '+str(output),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--run-paid-check',action='store_true');parser.add_argument('--profiles',default='luna_v1');parser.add_argument('--cases',choices=['pilot','development','holdout','all'],default='pilot')
    parser.add_argument('--repeat',type=int,choices=range(1,4),default=1);parser.add_argument('--max-usd',type=float,default=2);parser.add_argument('--name',default='luna-tuning-20261109')
    args=parser.parse_args()
    if not args.run_paid_check:raise SystemExit('Pass --run-paid-check for live, paid synthetic generation')
    asyncio.run(run(args))
