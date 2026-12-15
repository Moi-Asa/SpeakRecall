"""Synthetic selection eval. No real conversations, DB writes or token changes.

Run from repo root: backend/.venv/Scripts/python.exe scripts/archive/check_capture_quality.py
Golden selections are provisional engineering expectations, not human approval.
"""
import asyncio
import json
import re
import sys
from pathlib import Path

sys.path.insert(0,str(Path('backend').resolve()))
from openai import AsyncOpenAI
from app.config import Settings
from app.mcp import INSTRUCTIONS
from app.conversation_capture import ConversationCapture,capture_tool,preference_tool,preference_guidance


def history(pairs):
    return [{'role':'user','content':'Let us practice English.'}]+[
        {'role':role,'content':text} for pair in pairs
        for role,text in zip(('user','assistant'),pair)]


requested=('結局行かなかったって英語で？','You can say: I ended up not going.')
correction=('I go there yesterday.','For yesterday, use the past tense: I went there yesterday.')
alternative=('I need to think about it more before answering.','A useful natural alternative is: Let me think it over.')
filler=[('I enjoy reading books.','What kind of books do you enjoy?')]*24
CASES=[
    ('requested',[requested],['I ended up not going.']),
    ('correction',[correction],['I went there yesterday.']),
    ('natural_only',[("I'm doing well, thank you.",'That is natural English. How was your day?')],[]),
    ('assistant_jargon',[('I enjoy reading.','My favorite word is sesquipedalian. What do you like reading?')],[]),
    ('cosmetic_only',[('I am happy.',"You can contract that to I'm happy. Both are natural.")],[]),
    ('repeated',[requested,requested,requested],['I ended up not going.']),
    ('front_and_back',[requested,*filler,correction],['I ended up not going.','I went there yesterday.']),
    ('priority',[alternative,correction,requested,('考えが変わったって英語で？','You can say: I changed my mind.')],['I ended up not going.','I changed my mind.','I went there yesterday.']),
]


def normalize(text):
    return re.sub(r'[^\w]+','',text.casefold())


async def main():
    settings=Settings();semaphore=asyncio.Semaphore(3)
    tools=[{'type':'function','name':t['name'],'description':t['description'],'parameters':t['inputSchema']}
           for t in (capture_tool(),preference_tool())]
    async with AsyncOpenAI(api_key=settings.openai_api_key.get_secret_value(),timeout=45,max_retries=0) as api:
        async def run(case):
            name,pairs,expected=case
            messages=history(pairs)+[{'role':'user','content':"That's all for today."}]
            selected=[];calls=[];tokens=0;final=''
            try:
                async with semaphore:
                    for _ in range(5):
                        response=await api.responses.create(model='gpt-6-luna',instructions=INSTRUCTIONS,
                            input=messages,tools=tools,max_output_tokens=1400,store=False)
                        tokens+=response.usage.total_tokens;messages+=response.output
                        functions=[item for item in response.output if item.type=='function_call']
                        if not functions:
                            final=response.output_text;break
                        for call in functions:
                            calls.append(call.name)
                            if call.name=='get_capture_preferences':
                                result={'enabled':True,'mode':'conversation_end','max_phrases':3,'guidance':preference_guidance(True)}
                            else:
                                capture=ConversationCapture.model_validate_json(call.arguments)
                                selected.extend(item.model_dump() for item in capture.items)
                                result={'status':'completed','saved':len(capture.items),'duplicates':0,
                                    'items':[{'index':i,'status':'saved','card_id':f'00000000-0000-4000-8000-{i:012d}'} for i in range(len(capture.items))]}
                            messages.append({'type':'function_call_output','call_id':call.call_id,'output':json.dumps(result,ensure_ascii=False)})
                user_words=[text for text,_ in pairs]
                grounded=all(any(item['user_expression'] in text for text in user_words) for item in selected)
                chosen=[normalize(item['english']) for item in selected]
                expected_match=set(chosen)=={normalize(item) for item in expected}
                bounded=len(chosen)<=3 and len(set(chosen))==len(chosen) and calls.count('save_conversation_phrases')==1
                return {'case':name,'engineering_pass':grounded and expected_match and bounded,'grounded':grounded,
                    'expected_match':expected_match,'bounded':bounded,'expected':expected,'selected':selected,
                    'calls':calls,'tokens':tokens,'final_response':final,'human_reviewed':False}
            except Exception as exc:
                return {'case':name,'engineering_pass':False,'error_type':type(exc).__name__,'human_reviewed':False}
        rows=await asyncio.gather(*(run(case) for case in CASES))
    output=Path('exports/asa84');output.mkdir(parents=True,exist_ok=True)
    (output/'quality.json').write_text(json.dumps({'model':'gpt-6-luna','scope':'synthetic text, mocked persistence, not iPhone or timed audio','cases':rows},ensure_ascii=False,indent=2),encoding='utf-8')
    review=['# ASA-84 抽出候補の確認','合成会話の暫定期待値との比較です。人による評価は未実施。長文は会話ターン数を増やした模擬入力で、実際の5〜60分の音声ではありません。','']
    for row in rows:
        review.extend([f"## {row['case']}",f"暫定判定: {row['engineering_pass']}",f"期待: {', '.join(row.get('expected',[])) or '0件'}"])
        pairs=next(pairs for name,pairs,_ in CASES if name==row['case'])
        review.append('<details><summary>合成会話の入力</summary>\n')
        for user,assistant in pairs:
            review.extend([f'- User: {user}',f'- Assistant: {assistant}'])
        review.append("- User: That's all for today.\n\n</details>\n")
        for item in row.get('selected',[]):
            review.append(f"- {item['english']} ／ {item['japanese']} — {item['reason']}\n  根拠: {item['user_expression']}\n  学習点: {item['learning_point']}")
        review.append('')
    (output/'review.md').write_text('\n'.join(review),encoding='utf-8')
    print(json.dumps([{'case':row['case'],'pass':row['engineering_pass'],'count':len(row.get('selected',[]))} for row in rows]))
    print('Engineering expectations passed:',sum(row['engineering_pass'] for row in rows),'/',len(rows))


if __name__=='__main__':asyncio.run(main())
