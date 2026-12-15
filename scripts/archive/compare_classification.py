"""Fresh independent Classify versus archived integrated materials, identical 30 inputs."""
import asyncio,json,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'backend'));sys.path.insert(0,str(ROOT/'scripts'))
import compare_material_cost as capture
from app import phrases
from app.config import Settings
from app.phrases import ClassifyRequest,ai_metrics

async def run():
    cases=json.loads((ROOT/'scripts/evals/material_cost_inputs.json').read_text(encoding='utf-8'))
    archived=json.loads((ROOT/'exports/material-cost-comparison-20261109/results.json').read_text(encoding='utf-8'))['cases']
    integrated={r['id']:r for r in archived if r['variant']=='terra_compact'}
    settings=Settings();phrases.AsyncOpenAI=capture.client_factory
    out=ROOT/'exports/asa67/classification-results.json';rows=json.loads(out.read_text(encoding='utf-8'))['cases'] if out.exists() else []
    sem=asyncio.Semaphore(3)
    async def one(c):
        if any(r['id']==c['id'] for r in rows):return
        prior=integrated[c['id']]
        assert all(c[k]==prior[k] for k in ('japanese','english','context'))
        async with sem:
            wire={};token=capture.CAPTURE.set(wire);metrics={'calls':0,'input':0,'output':0};mt=ai_metrics.set(metrics);start=time.monotonic();result=None;error=None
            try:result=(await phrases.classify_expression(ClassifyRequest(**{k:c[k] for k in ('japanese','english','context')}),settings)).model_dump()
            except Exception as e:error=type(e).__name__
            finally:capture.CAPTURE.reset(token);ai_metrics.reset(mt)
            rows.append({**c,'independent':result,'error_type':error,'duration_ms':round((time.monotonic()-start)*1000),'metrics':metrics,'cost_usd':capture.cost(settings.openai_expression_model,wire.get('usage')),'integrated':{k:prior['materials'][k] for k in ('practiceType','targetExpression')},'archived_integrated_duration_ms':prior['duration_ms'],'integrated_cost_usd':prior['cost_usd']})
            tmp=out.with_suffix('.tmp');tmp.write_text(json.dumps({'scope':'Same confirmed inputs. Independent Classify measured now; integrated materials from archived paired 30-case run, not a simultaneous latency control. No cards/quota writes.','cases':sorted(rows,key=lambda r:r['id'])},ensure_ascii=False,indent=2),encoding='utf-8');tmp.replace(out)
            print(f'{len(rows)}/30 classify {c["id"]}',flush=True)
    await asyncio.gather(*(one(c) for c in cases))
if __name__=='__main__':
    if '--run-paid-check' not in sys.argv:raise SystemExit('Pass --run-paid-check')
    asyncio.run(run())
