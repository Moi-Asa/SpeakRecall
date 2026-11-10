"""Small synthetic voice/evaluation benchmark. Never accesses user cards or microphone."""
import asyncio
import json
import math
import statistics
import sys
import time
from pathlib import Path
from uuid import uuid4

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from app.config import Settings
from app.cloud import CloudUser
from app.voice import EvaluationInput,VoiceService,wav_seconds

class MeasurementCloud:
    def __init__(self):self.metrics=[]
    async def rpc(self,*args,**kwargs):return {'allowed':True}
    async def rest(self,*args,**kwargs):self.metrics.append(kwargs['body'])

async def main():
    settings=Settings();cloud=MeasurementCloud();service=VoiceService(settings,cloud);user=CloudUser(str(uuid4()),'isolated-benchmark')
    async def saved(*args):return {'prompt':'結局家にいた。','reference':'I ended up staying home.','target':'end up + -ing','forms':['end up'],'practice_type':'pattern','context':'','partner':''}
    service.card_question=saved
    results=[];wav=ROOT/'exports/asa71/synthetic-answer.wav'
    for index in range(3 if wav.exists() else 0):
        started=time.perf_counter()
        try:
            value=await service.transcribe(user,uuid4(),uuid4(),'synthetic',wav.read_bytes())
            results.append({'operation':'transcribe','seconds':time.perf_counter()-started,'result':value,'metrics':cloud.metrics[-1],'estimated_usd':wav_seconds(wav.read_bytes())*.0045/60})
        except Exception as error:results.append({'operation':'transcribe','failed':type(error).__name__});break
    cases=[('target_used','I ended up staying home.'),('natural_paraphrase','I stayed home in the end.'),('wrong_meaning','I ended up going to work.'),('grammar_error','I end up stayed home.'),('unclear','maybe home end no')]
    for name,answer in cases:
        started=time.perf_counter()
        try:
            value=await service.evaluate(user,uuid4(),EvaluationInput(request_id=uuid4(),exercise_id='synthetic',transcript=answer))
            metrics=cloud.metrics[-1];cost=(metrics.get('input_tokens',0)*.1+metrics.get('output_tokens',0)*.5)/1000000
            results.append({'operation':'evaluate','case':name,'answer':answer,'seconds':time.perf_counter()-started,'result':value,'metrics':metrics,'estimated_usd':cost})
        except Exception as error:results.append({'operation':'evaluate','case':name,'failed':type(error).__name__})
    summary={}
    for operation in ['transcribe','evaluate']:
        values=sorted(row['seconds'] for row in results if row['operation']==operation and 'seconds' in row)
        if values:summary[operation]={'n':len(values),'p50_seconds':statistics.median(values),'p95_seconds':values[math.ceil(len(values)*.95)-1]}
    result={'synthetic_only':True,'not_iphone_end_to_end':True,'summary':summary,'estimated_total_usd':sum(row.get('estimated_usd',0) for row in results),'samples':results}
    path=ROOT/'exports/asa71/measurements.json';path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({'summary':summary,'estimated_total_usd':result['estimated_total_usd'],'failures':sum('failed' in row for row in results)},ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
