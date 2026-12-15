"""Five opt-in checks of the selected-English insight in the existing materials call."""
import asyncio,json,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'backend'));sys.path.insert(0,str(ROOT/'scripts'))
import compare_material_cost as capture
from app import phrases
from app.config import Settings
from app.phrases import MaterialsRequest,ai_metrics
async def main():
    path=ROOT/'exports/asa67/deferred-insight-results.json'
    if path.exists():raise SystemExit('Existing paid results preserved; do not silently rerun')
    cases=[c for c in json.loads((ROOT/'scripts/evals/material_cost_inputs.json').read_text(encoding='utf-8')) if c['id'] in (2,6,8,11,26)]
    phrases.AsyncOpenAI=capture.client_factory;settings=Settings();sem=asyncio.Semaphore(3);rows=[]
    async def one(c):
        async with sem:
            metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics);wire={};wt=capture.CAPTURE.set(wire);start=time.monotonic();result=None;error=None
            try:result=(await phrases.generate_materials(MaterialsRequest(**{k:c[k] for k in ('japanese','english','context')}),settings)).model_dump(mode='json',by_alias=True)
            except Exception as e:error=getattr(e,'detail',{'code':type(e).__name__})
            finally:ai_metrics.reset(token);capture.CAPTURE.reset(wt)
            rows.append({**c,'duration_ms':round((time.monotonic()-start)*1000),'result':result,'error':error,'metrics':metrics,'provider_output':wire.get('provider_output'),'cost_usd':capture.cost(settings.openai_materials_model,wire.get('usage'))})
    await asyncio.gather(*(one(c) for c in cases));path.write_text(json.dumps(sorted(rows,key=lambda r:r['id']),ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps([{'id':r['id'],'accepted':r['result'] is not None,'has_insight':bool((r['result'] or {}).get('expressionInsight')),'error':r['error']} for r in rows]),flush=True)
if __name__=='__main__':
    if '--run-paid-check' not in sys.argv:raise SystemExit('Pass --run-paid-check')
    asyncio.run(main())
