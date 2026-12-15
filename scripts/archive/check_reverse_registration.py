"""ASA68 opt-in English-to-Japanese checks, no cards or quota writes."""
import asyncio,json,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'backend'));sys.path.insert(0,str(ROOT/'scripts'))
import compare_material_cost as capture
from app import phrases
from app.config import Settings
from app.phrases import ai_metrics
from app.japanese_prompt import EnglishPromptRequest
CASES=[('OK','相手の提案を了承する'),('No way!','友人が宝くじで当せんしたと聞いて驚く'),('No way!','無理な頼みを強く拒否する'),('I wish I’d known.',''),('I think it was Monday.',''),("I didn't use to drink coffee.",''),('I’m off!','家を出る前に家族へ声をかける'),('I’m down.','友人から映画に誘われ、賛成する'),('That’s sick!','友人のすごい演奏を褒める'),('That’s not what I meant.',''),('Are you free tomorrow?',''),('Sorry. I can’t make it.','誘われた会合に行けない'),('I’d rather stay home.',''),('I can’t help laughing.',''),('You shouldn’t have.','プレゼントをくれた友人に感謝する')]
async def main():
    folder=ROOT/'exports/asa68';folder.mkdir(exist_ok=True,parents=True);path=folder/'reverse-results.json'
    if path.exists():raise SystemExit('Existing paid results preserved')
    settings=Settings();phrases.AsyncOpenAI=capture.client_factory;sem=asyncio.Semaphore(3);rows=[]
    async def one(index,english,context):
        async with sem:
            metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics);start=time.monotonic();result=None;error=None
            try:result=(await phrases.generate_japanese_prompt(EnglishPromptRequest(english=english,context=context),settings)).model_dump()
            except Exception as e:error=getattr(e,'detail',{'type':type(e).__name__})
            finally:ai_metrics.reset(token)
            rows.append({'id':index,'english':english,'context':context,'result':result,'error':error,'duration_ms':round((time.monotonic()-start)*1000),'metrics':metrics})
    await asyncio.gather(*(one(i+1,*c) for i,c in enumerate(CASES)))
    path.write_text(json.dumps(sorted(rows,key=lambda r:r['id']),ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps([{'id':r['id'],'ok':bool(r['result']),'duration_ms':r['duration_ms'],'error':r['error']} for r in rows]),flush=True)
if __name__=='__main__':
    if '--run-paid-check' not in sys.argv:raise SystemExit('Pass --run-paid-check')
    asyncio.run(main())
