"""Opt-in paired experiment: same 30 confirmed inputs, three provider configurations.

Never authenticates users or writes cards. Synthetic responses stay under exports/.
"""
import argparse
import asyncio
import contextvars
import json
import re
import statistics
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx
from openai import AsyncOpenAI
from fastapi import HTTPException

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from app.config import Settings
from app import phrases
from app.phrases import MaterialsRequest, ai_metrics
from app.prompts import prompt_for

CAPTURE=contextvars.ContextVar('comparison_capture',default=None)
VARIANTS={'terra_original':('gpt-6.1-terra',False),'terra_compact':('gpt-6.1-terra',True),'luna_compact':('gpt-6-luna',True)}
RATES={'gpt-6.1-terra':(1,5),'gpt-6-luna':(.1,.5)}

def cost(model,usage):
    if not usage:return None
    return (usage['input_tokens']*RATES[model][0]+usage['output_tokens']*RATES[model][1])/1e6

async def capture(response):
    await response.aread()
    record=CAPTURE.get()
    if record is None:return
    try:
        data=response.json()
        if isinstance(data.get('usage'),dict):record['usage']=data['usage']
        texts=[p['text'] for o in data.get('output',[]) if o.get('type')=='message' for p in o.get('content',[]) if p.get('type')=='output_text']
        if texts:record['provider_output']=json.loads(''.join(texts))
    except (ValueError,KeyError,TypeError):pass

def client_factory(**kwargs):
    return AsyncOpenAI(**kwargs,http_client=httpx.AsyncClient(event_hooks={'response':[capture]}))

def summarize(rows):
    result={}
    for variant in VARIANTS:
        group=[row for row in rows if row['variant']==variant]
        valid=[row for row in group if row['status']=='succeeded']
        known=[row for row in group if row.get('cost_usd') is not None]
        def mean(key):
            values=[row[key] for row in group if isinstance(row.get(key),(int,float))]
            return statistics.mean(values) if values else None
        spent=sum(row['cost_usd'] for row in known)
        result[variant]={'attempts':len(group),'accepted':len(valid),'failed':len(group)-len(valid),
            'known_usage':len(known),'mean_input_tokens':mean('input_tokens'),'mean_output_tokens':mean('output_tokens'),
            'mean_duration_ms':mean('duration_ms'),'total_usd':spent,'mean_attempt_jpy_at_160':spent*160/len(known) if known else None,
            'cost_per_accepted_jpy_including_failures':spent*160/len(valid) if valid and len(known)==len(group) else None}
    return result

def review_markdown(rows):
    lines=['# 同じ30フレーズの教材生成比較','', '各条件1回、再生成なし。自動検証の成功は意味・自然さの合格を保証しない。','']
    for index in sorted({r['id'] for r in rows}):
        group=[r for r in rows if r['id']==index]
        row=group[0];lines.extend([f"## {index}. {row['japanese']}",f"場面：{row['context']}",f"確定英文：{row['english']}",''])
        for row in group:
            lines.extend([f"### {row['variant']} — {row['status']}",f"tokens {row.get('input_tokens')} → {row.get('output_tokens')} / {row['duration_ms']/1000:.2f}秒 / {(row.get('cost_usd') or 0)*160:.4f}円",''])
            material=row.get('materials')
            if material:
                lines.extend([f"分類：{material['practiceType']} / {material['targetExpression']}",f"説明：{material['explanation']}",f"原文指示：{material['sentence_practice']['prompt']}",''])
                for i,q in enumerate(material['variations'],1):lines.append(f"- 応用{i}：{q['prompt']} → {q['reference']}")
                for i,q in enumerate(material['conversations'],1):lines.append(f"- 会話{i}：{q['context']} / 相手：{q['partner']} / 指示：{q['prompt']} → {q['reference']}")
            else:
                lines.append(f"失敗：{row.get('code')} / {row.get('reason')} / {json.dumps(row.get('issues',[]),ensure_ascii=False)}")
                if row.get('provider_output'):lines.extend(['```json',json.dumps(row['provider_output'],ensure_ascii=False,indent=2),'```'])
            lines.append('')
    return '\n'.join(lines)+'\n'

async def run(args):
    source=ROOT/'scripts/evals/material_cost_inputs.json'
    cases=json.loads(source.read_text(encoding='utf-8'))[:args.limit]
    assert all(row.get('english') for row in cases)
    if not re.fullmatch(r'[A-Za-z0-9-]+',args.name):raise SystemExit('Invalid experiment name')
    if args.max_usd<=0:raise SystemExit('Cost guard must be positive')
    settings=Settings(_env_file=ROOT/'backend/.env')
    if not settings.openai_api_key.get_secret_value():raise SystemExit('API key is not configured')
    directory=ROOT/'exports'/args.name;directory.mkdir(parents=True,exist_ok=True)
    output=directory/'results.json'
    rows=json.loads(output.read_text(encoding='utf-8'))['cases'] if output.exists() else []
    inputs={row['id']:row for row in json.loads(source.read_text(encoding='utf-8'))}
    for row in rows:
        if row.get('variant') not in VARIANTS or row.get('id') not in inputs:raise SystemExit('Existing results use a different experiment')
        if any(row.get(key)!=inputs[row['id']][key] for key in ('japanese','context','english')):raise SystemExit('Existing results use different inputs; choose a new experiment name')
    phrases.AsyncOpenAI=client_factory
    semaphore=asyncio.Semaphore(3)
    def save():
        data={'at':datetime.now(timezone.utc).isoformat(),'source':str(source.relative_to(ROOT)),
            'scope':'Same synthetic confirmed English, 4 applications + 2 conversations; one provider call per arm, no retries, no cloud writes. No prompt-cache discount in cost estimates.',
            'usd_jpy_assumption':160,'rates_per_million':RATES,'summary':summarize(rows),'cases':sorted(rows,key=lambda r:(r['id'],list(VARIANTS).index(r['variant'])))}
        temporary=output.with_suffix('.tmp')
        temporary.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8');temporary.replace(output)
        (directory/'review.md').write_text(review_markdown(data['cases']),encoding='utf-8')
    async def one(case,variant):
        if any(row['id']==case['id'] and row['variant']==variant for row in rows):return
        async with semaphore:
            spent=sum(row.get('cost_usd') or 0 for row in rows)
            if spent+.18>args.max_usd:raise RuntimeError('Experiment cost guard reached')
            model,compact=VARIANTS[variant]
            configured=settings.model_copy(update={'openai_materials_model':model,'ai_compact_materials':compact})
            row={k:case[k] for k in ('id','japanese','context','english')};row.update(variant=variant,model=model,status='running',prompt_version=prompt_for('compact_materials' if compact else 'materials')[0])
            raw={};capture_token=CAPTURE.set(raw);metrics={'calls':0,'input':0,'output':0};metric_token=ai_metrics.set(metrics);started=time.monotonic()
            try:
                material=await phrases.generate_materials(MaterialsRequest(japanese=case['japanese'],context=case['context'],english=case['english']),configured)
                row.update(status='succeeded',materials=material.model_dump(mode='json',by_alias=True))
            except HTTPException as error:
                row.update(status='failed',code=error.detail.get('code'),reason=error.detail.get('reason'),issues=error.detail.get('issues',[]))
            except Exception as error:row.update(status='failed',code=type(error).__name__)
            finally:
                row.update(duration_ms=round((time.monotonic()-started)*1000),calls=metrics['calls'])
                usage=raw.get('usage');row.update(input_tokens=usage.get('input_tokens') if usage else None,output_tokens=usage.get('output_tokens') if usage else None,cost_usd=cost(model,usage))
                if 'provider_output' in raw:row['provider_output']=raw['provider_output']
                CAPTURE.reset(capture_token);ai_metrics.reset(metric_token);rows.append(row);save()
            print(json.dumps({k:row.get(k) for k in ('id','variant','status','code','reason','input_tokens','output_tokens','duration_ms')},ensure_ascii=False),flush=True)
    await asyncio.gather(*(one(case,variant) for case in cases for variant in VARIANTS))
    print(json.dumps(summarize(rows),ensure_ascii=False,indent=2),flush=True)
    print('Results: '+str(output),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--run-paid-check',action='store_true');parser.add_argument('--limit',type=int,choices=range(1,31),default=30)
    parser.add_argument('--name',default='material-cost-comparison-20261109');parser.add_argument('--max-usd',type=float,default=2)
    args=parser.parse_args()
    if not args.run_paid_check:raise SystemExit('Pass --run-paid-check: up to 90 paid calls for 30 synthetic inputs')
    asyncio.run(run(args))
