"""Opt-in Two-call live AI addition test. Synthetic data only; never writes cards."""
import argparse,asyncio,contextvars,html,json,sys,time
from pathlib import Path
from datetime import datetime,timezone,timedelta
import httpx
from openai import AsyncOpenAI
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from app.config import Settings
from app import phrases
from app.phrases import GenerateRequest,MaterialsRequest,ai_metrics
from app.prompts import prompt_for
from fastapi import HTTPException
CASES=[
 ('やっぱりいいや','友人に手伝いを頼みかけたが、自分でできそうなので取り消す'),
 ('結局家にいた','週末の予定を友人に振り返っている'),
 ('まったく同感です','同僚の意見に強く賛成する'),
 ('やっとわかった','難しかった問題を自分で考えて解けた'),
 ('知っていればよかった','大切な情報を後から知って後悔している'),
 ('まさか！','友人が宝くじで高額当せんしたと聞いた'),
 ('それはさすがに無理','明日までに大量の仕事を終えるよう頼まれ、丁寧に断りたい'),
 ('月曜日だった気がする','出来事が何曜日だったか、確信はないが答える'),
 ('行くのをためらった','初めての集まりに参加するのが気が進まなかった'),
 ('会えるのを楽しみにしています','久しぶりに会う友人へ伝える'),
 ('以前はここで働いていた','昔の職場を案内している'),
 ('歩く方がいい','タクシーか徒歩かを選ぶ場面'),
 ('試してみる価値はある','新しい方法を使うか迷っている友人へ提案する'),
 ('その申し出を断った','仕事のオファーを受けなかったと話す'),
 ('言おうとしていたことを忘れた','話し始めた途中で内容を思い出せなくなった'),
 ('もう少しゆっくり話してもらえますか','聞き取れないので丁寧にお願いする'),
 ('慣れるまで時間がかかった','新しい仕事での生活を振り返る'),
 ('行ってきます','家を出る直前に家族へ声をかける'),
 ('なるほど、それなら納得です','相手の説明を聞いて理解した'),
 ('気にしないで','小さな失敗を謝る友人を安心させたい'),
 ('どう動く仕組みなのか、まだ理解できない','説明書を読んで機械を調べているが、まだ仕組みがつかめない'),
 ('もう少しで電車に乗り遅れるところだった','駅に着いて何とか間に合ったと友人に話す'),
 ('知っていたら手伝ったのに','友人が困っていたことを後から聞いた'),
 ('なんとか間に合った','ぎりぎりで締切までに仕事を終えた'),
 ('それはあなた次第です','どちらの予定にするか相手に任せる'),
 ('そういう意味で言ったんじゃない','自分の発言を誤解した相手へ説明する'),
 ('念のため傘を持っていく','雨が降るかもしれないので準備する'),
 ('約束を守るべきだった','約束を破った自分の行動を後悔する'),
 ('あまり気が進まない','誘われた映画を見に行くことをやんわりためらう'),
 ('まだ決めていない','週末に何をするか尋ねられたが未定である'),
]
CAPTURE=contextvars.ContextVar('capture',default=None)
async def capture(response):
 await response.aread()
 try:
  data=response.json()
  texts=[p['text'] for o in data.get('output',[]) if o.get('type')=='message' for p in o.get('content',[]) if p.get('type')=='output_text']
  if texts and CAPTURE.get() is not None:CAPTURE.get()['provider_output']=json.loads(''.join(texts))
 except (ValueError,KeyError,TypeError):pass

def client_factory(**kwargs):
 return AsyncOpenAI(**kwargs,http_client=httpx.AsyncClient(event_hooks={'response':[capture]}))

async def run(args):
 settings=Settings(_env_file=ROOT/'backend/.env')
 directory=ROOT/'exports'/args.name;directory.mkdir(parents=True,exist_ok=True)
 outfile=directory/'results.json'
 records=json.loads(outfile.read_text(encoding='utf-8'))['cases'] if outfile.exists() else []
 phrases.AsyncOpenAI=client_factory
 semaphore=asyncio.Semaphore(2)
 def save():
  outfile.write_text(json.dumps({'created_at_jst':datetime.now(timezone(timedelta(hours=9))).isoformat(),'scope':'Synthetic Japanese inputs; main candidate selected; suggestion then combined classification/material generation, using the app prompts and validators. No auth/quota/cloud-card write test. No automatic retries.','cases':sorted(records,key=lambda r:r['id'])},ensure_ascii=False,indent=2),encoding='utf-8')
 async def one(index,japanese,context):
  if any(r['id']==index for r in records):return
  async with semaphore:
   started=time.monotonic();record={'id':index,'japanese':japanese,'context':context,'stages':[],'status':'running'}
   async def stage(operation,provider,payload):
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics);raw={};rawtoken=CAPTURE.set(raw);at=time.monotonic()
    entry={'operation':operation,'prompt_version':prompt_for(operation)[0]}
    try:
     result=await provider(payload,settings)
     entry['status']='succeeded';return result
    except HTTPException as error:
     entry.update(status='failed',code=error.detail.get('code'),reason=error.detail.get('reason'),issues=error.detail.get('issues',[]))
     if 'provider_output' in raw:entry['rejected_output']=raw['provider_output']
     raise
    finally:
     entry.update(model=metrics.get('model'),input_tokens=metrics['input'] if metrics.get('usage_known') else None,output_tokens=metrics['output'] if metrics.get('usage_known') else None,calls=metrics['calls'],duration_ms=round((time.monotonic()-at)*1000))
     record['stages'].append(entry);ai_metrics.reset(token);CAPTURE.reset(rawtoken)
   try:
    suggestions=await stage('suggest',phrases.suggest_expressions,GenerateRequest(japanese=japanese,context=context))
    record['suggestions']=suggestions.model_dump(mode='json');record['english']=suggestions.main.english
    material=await stage('materials',phrases.generate_materials,MaterialsRequest(japanese=japanese,context=context,english=suggestions.main.english))
    record['classification']={'practiceType':material.practice_type,'targetExpression':material.target_structure,'source':'materials'}
    record['materials']=material.model_dump(mode='json',by_alias=True);record['status']='succeeded'
   except HTTPException:record['status']='failed'
   except Exception as error:record.update(status='failed',code=type(error).__name__)
   record['duration_ms']=round((time.monotonic()-started)*1000);records.append(record);save()
   print(json.dumps({'id':index,'status':record['status'],'stages':[{k:v for k,v in s.items() if k!='rejected_output'} for s in record['stages']]},ensure_ascii=False),flush=True)
 await asyncio.gather(*(one(i,j,c) for i,(j,c) in enumerate(CASES[:args.limit],1)))
 print('Results: '+str(outfile),flush=True)
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--run-paid-check',action='store_true');parser.add_argument('--name',default='phrase-addition-30-two-call-20261106');parser.add_argument('--limit',type=int,choices=range(1,31),default=30);args=parser.parse_args()
 if not args.run_paid_check:raise SystemExit('Pass --run-paid-check: up to 60 paid provider calls for 30 synthetic additions')
 asyncio.run(run(args))
