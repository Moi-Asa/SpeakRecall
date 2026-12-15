"""Opt-in paired 30-case Suggest benchmark. No card/account/quota writes."""
import argparse,asyncio,json,math,sys,time,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'backend'));sys.path.insert(0,str(ROOT/'scripts'))
import compare_material_cost as capture
from app.config import Settings
from app.phrases import ExpressionSuggestions,GenerateRequest
from suggest_profiles import BASELINE,QUICK,QuickSuggestions

PROFILES={'rich':(BASELINE,ExpressionSuggestions,'none'),'quick':(QUICK,QuickSuggestions,'none'),'quick_low':(QUICK,QuickSuggestions,'low')}
OUT=ROOT/'exports/asa67'
def digest(value):return hashlib.sha256(json.dumps(value,ensure_ascii=False,sort_keys=True).encode()).hexdigest()
def summarize(rows):
    summary={}
    for name in PROFILES:
        group=[r for r in rows if r['profile']==name];times=sorted(r['duration_ms'] for r in group)
        if not times:continue
        known=[r for r in group if r['cost_usd'] is not None]
        summary[name]={'n':len(group),'succeeded':sum(r['status']=='succeeded' for r in group),'p50_ms':times[math.ceil(len(times)*.5)-1],'p95_ms':times[math.ceil(len(times)*.95)-1],
            'mean_input_tokens':sum(r['input_tokens'] for r in known)/len(known) if known else None,'mean_output_tokens':sum(r['output_tokens'] for r in known)/len(known) if known else None,'known_total_usd':sum(r['cost_usd'] for r in known),'known_usage':len(known)}
    return summary
async def run(args):
    cases=json.loads((ROOT/'scripts/evals/material_cost_inputs.json').read_text(encoding='utf-8'))
    settings=Settings();model=settings.openai_expression_model
    manifest={'inputs_sha256':digest(cases),'profiles':{name:{'prompt':p,'effort':e,'schema':s.model_json_schema()} for name,(p,s,e) in PROFILES.items()},'model':model,'max_output_tokens':3600,'timeout_seconds':settings.ai_timeout_seconds,'retries':0,'concurrency':3,'scope':'synthetic inputs only; no Supabase, auth, cards or quota writes','rates_snapshot':capture.RATES}
    signature=digest(manifest);OUT.mkdir(exist_ok=True,parents=True)
    file=OUT/'suggest-results.json';rows=[]
    if file.exists():
        previous=json.loads(file.read_text(encoding='utf-8'))
        if previous['manifest_sha256']!=signature:raise ValueError('Cannot mix changed profiles/inputs with paid results')
        rows=previous['cases']
    (OUT/'suggest-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
    def save():
        temp=file.with_suffix('.tmp');temp.write_text(json.dumps({'manifest_sha256':signature,'summary':summarize(rows),'cases':sorted(rows,key=lambda r:(r['id'],r['profile']))},ensure_ascii=False,indent=2),encoding='utf-8');temp.replace(file)
    done={(r['id'],r['profile']) for r in rows};sem=asyncio.Semaphore(3)
    async def one(case,name):
        if (case['id'],name) in done:return
        async with sem:
            if sum(r['cost_usd'] if r['cost_usd'] is not None else .03 for r in rows)>.5:raise RuntimeError('Experiment spending cap reached')
            prompt,schema,effort=PROFILES[name];wire={};token=capture.CAPTURE.set(wire);start=time.monotonic();result=None;error=None
            try:
                async with capture.client_factory(api_key=settings.openai_api_key.get_secret_value(),timeout=settings.ai_timeout_seconds,max_retries=0) as client:
                    response=await client.responses.parse(model=model,instructions=prompt,input=json.dumps(GenerateRequest(japanese=case['japanese'],context=case['context']).model_dump(),ensure_ascii=False),reasoning={'effort':effort},store=False,max_output_tokens=3600,text_format=schema)
                if response.status!='completed' or response.output_parsed is None:raise ValueError('incomplete_response')
                result=ExpressionSuggestions.model_validate(response.output_parsed.model_dump()).model_dump(mode='json',exclude_none=True)
            except Exception as exc:error=type(exc).__name__
            finally:capture.CAPTURE.reset(token)
            usage=wire.get('usage');cost=capture.cost(model,usage)
            rows.append({'id':case['id'],'japanese':case['japanese'],'context':case['context'],'profile':name,'model':model,'effort':effort,'status':'succeeded' if result else 'failed','error_type':error,'duration_ms':round((time.monotonic()-start)*1000),'input_tokens':usage['input_tokens'] if usage else None,'output_tokens':usage['output_tokens'] if usage else None,'cost_usd':cost,'result':result,'provider_output':wire.get('provider_output')})
            save();print(f'{len(rows)}/90 {name} {case["id"]} {rows[-1]["status"]} {rows[-1]["duration_ms"]}ms',flush=True)
    # Rotate profile order per case, so time-of-run is not a single-profile confound.
    tasks=[];names=list(PROFILES)
    for i,c in enumerate(cases):
        for name in names[i%3:]+names[:i%3]:tasks.append(one(c,name))
    await asyncio.gather(*tasks);save();print(json.dumps(summarize(rows)),flush=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--run-paid-check',action='store_true',required=True);asyncio.run(run(parser.parse_args()))
