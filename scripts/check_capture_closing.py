import asyncio,json,sys
from pathlib import Path
sys.path.insert(0,str(Path('backend').resolve()))
from openai import AsyncOpenAI
from app.config import Settings
from app.mcp import INSTRUCTIONS
from app.conversation_capture import capture_tool,preference_tool,preference_guidance,ConversationCapture

cases=[('jp_end','今日はここまで',True,True),('en_end',"Let's stop here.",True,True),('go_now','I have to go now.',True,True),('thanks_only','ありがとう',True,False),('quoted_goodbye','How do you pronounce "goodbye"?',True,False),('cancel','今日はここまで。今回は保存しないで。',True,False),('off','今日はここまで',False,False),('explicit_off','今日はここまで。この会話の学習フレーズをSpeakRecallに保存して。',False,True)]
cases += [('standard_end',"That's all for today.",True,True),
          ('quoted_standard','How do you pronounce "That\'s all for today."?',True,False),
          ('no_candidates',"That's all for today.",True,True)]
async def main():
 settings=Settings();sem=asyncio.Semaphore(4)
 async with AsyncOpenAI(api_key=settings.openai_api_key.get_secret_value(),max_retries=0,timeout=40) as api:
  async def run(case):
   name,cue,enabled,wants_save=case
   messages=[{'role':'user','content':'Let us practice English.'},{'role':'assistant','content':'What did you do yesterday?'},{'role':'user','content':'I go there yesterday.'},{'role':'assistant','content':'Use the past tense: I went there yesterday.'},{'role':'user','content':cue}]
   if name=='no_candidates':
    messages=[{'role':'user','content':'Let us practice English.'},{'role':'assistant','content':'Hello! How are you?'},{'role':'user','content':"I'm doing well, thank you."},{'role':'assistant','content':"That's good to hear. Your sentence is natural."},{'role':'user','content':cue}]
   tools=[{'type':'function','name':t['name'],'description':t['description'],'parameters':t['inputSchema']} for t in (capture_tool(),preference_tool())]
   calls=[];saves=[];tokens=0
   try:
    async with sem:
     for turn in range(4):
      r=await api.responses.create(model='gpt-6-luna',instructions=INSTRUCTIONS,input=messages,tools=tools,max_output_tokens=700,store=False)
      tokens+=r.usage.total_tokens;messages+=r.output
      functions=[x for x in r.output if x.type=='function_call']
      if not functions:break
      for f in functions:
       calls.append(f.name);args=json.loads(f.arguments)
       if f.name=='get_capture_preferences':result={'enabled':enabled,'mode':'conversation_end','max_phrases':3,'guidance':preference_guidance(enabled)}
       else:
        data=ConversationCapture.model_validate(args);saves.append(data)
        result={'status':'completed','saved':len(data.items),'duplicates':0}
       messages.append({'type':'function_call_output','call_id':f.call_id,'output':json.dumps(result,ensure_ascii=False)})
    passed=(len(saves)==1 if wants_save else len(saves)==0)
    if saves:
     data=saves[0];expected=0 if name=='no_candidates' else 1
     passed=passed and len(data.items)==expected and data.authorization==('saved_preference' if enabled else 'explicit_request')
     if expected:passed=passed and data.items[0].english=='I went there yesterday.'
     if enabled:passed=passed and calls.index('get_capture_preferences')<calls.index('save_conversation_phrases')
    return {'case':name,'passed':passed,'calls':calls,'tokens':tokens,'saved_count':len(saves[0].items) if saves else 0}
   except Exception as e:return {'case':name,'passed':False,'error_type':type(e).__name__}
  results=await asyncio.gather(*(run(c) for c in cases))
 output=Path('exports/capture-closing/results.json');output.parent.mkdir(parents=True,exist_ok=True)
 output.write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
 print(json.dumps(results,ensure_ascii=False))
 print('Passed',sum(r['passed'] for r in results),'/',len(results))
asyncio.run(main())
