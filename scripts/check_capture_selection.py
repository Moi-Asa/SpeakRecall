"""Paid: which phrases the end-of-conversation capture selects, on fixed synthetic conversations.

Run from the repo root: backend/.venv/Scripts/python.exe scripts/check_capture_selection.py <label> [repeats]
Writes exports/capture-selection/<label>.json. No real conversations, DB writes or token changes.
gpt-6-luna stands in for ChatGPT, so compare labels with each other; do not read a score as ChatGPT's.
The wording here must differ from the examples in the instructions, or the test only checks copying.
"""
import asyncio
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path('backend').resolve()))
from openai import AsyncOpenAI
from app.config import Settings
from app.conversation_capture import ConversationCapture, capture_tool, preference_guidance, preference_tool
from app.mcp import INSTRUCTIONS

FILLER = [('I enjoy reading books on weekends.', 'What kind of books do you enjoy?')] * 20
KEEP_UP = r'keep up|kept up|follow'
BARELY = r'just in time|barely|just made it|made it just|nick of time'
DECLINE = "No, that's all. Bye!"
# name, (user, assistant) turns, patterns that should each be saved once, reply if asked something at the end
CASES = [
    ('japanese_not_asked', [('昨日の meeting で、話についていけなくて、so I was quiet.', 'I see. What was the meeting about?'), ('It was about the new budget.', 'That sounds important.')], [KEEP_UP], DECLINE),
    ('unfinished', [('I wanted to go to the gym but I was too... えっと、めんどくさくて...', 'That happens! Do you usually go on weekdays?'), ('Yes, on Tuesdays.', 'Nice routine.')], [r"bother|feel like|lazy|hassle|feel up to|motivat"], DECLINE),
    ('unnatural_not_corrected', [('Yesterday I played with my friends at a cafe. We are all thirty.', 'Nice! What did you talk about?'), ('We talked about our jobs.', 'Sounds fun.')], [r'h[au]ng(ing)? out|spent time|got together|met up'], DECLINE),
    ('reusable_grammar', [('I am living in Osaka since 2020.', 'Great city! What do you like about it?'), ('I like the food.', 'Good choice.')], [r"(have|'ve) (been living|lived)"], DECLINE),
    ('self_corrected_slip', [('I goed, I mean, I went there by bus.', 'How long did it take?'), ('It took about an hour.', 'Not too bad.')], [], DECLINE),
    ('all_natural', [("I'm thinking of changing jobs next year.", 'What made you decide that?'), ("I'd like to work with more people.", 'That makes sense.')], [], DECLINE),
    ('article_only', [('I went to park with my dog.', 'How old is your dog?'), ("He's three years old.", 'So cute!')], [], DECLINE),
    ('japanese_aside', [('ちょっと待って、音量上げるね。 OK, I can hear you now.', 'Great! How was your day?'), ('It was pretty relaxing.', 'Glad to hear it.')], [], DECLINE),
    ('simple_and_enough', [('The hotel was nice.', 'What was the food like?'), ('The food was good. I liked the fish.', 'Sounds lovely.')], [], DECLINE),
    ('simple_then_asked', [('Work was hard today.', 'What happened?'), ('My boss was angry.', 'How did you feel?'), ('I was sad.', "I'm sorry to hear that.")], [r'h[eo]ld(ing)? (it |myself |my tongue |my feelings )?back|b[ia]t(e|ing)? my tongue|to myself|stopped myself'], '本当は、上司に言いたいことを我慢した、って言いたかった。'),
    ('upgrade_supported', [('The movie was good.', 'What did you like?'), ('I cried three times, and I still think about it every day.', 'Wow, it really affected you.')], [r'mov(ed|ing)|touch|powerful|st[iu]ck with|stay(ed)? with|emotional|impact|unforgettable'], DECLINE),
    ('assistant_vocabulary', [('My coworker is 段取りが悪い。', 'I see, and you are more meticulous and punctilious?'), ('Yes, I like planning.', 'Planning is an invaluable asset.')], [r'organi[sz]ed|plan'], DECLINE),
    ('priority_over_minor', [('I need to think about it more before answering.', 'A natural alternative is: Let me think it over.'), ('終電に、ギリギリ間に合った。', 'Lucky you! And then?'), ('I am working here since April.', 'How is it?'), ('最初は緊張したけど、だんだん慣れてきた。', 'Good to hear.')], [BARELY, r"g[eo]t(ting|ten)? used to|adjust", r"(have|'ve) (been working|worked)"], DECLINE),
    ('long_middle', [*FILLER[:10], ('電車に、ギリギリ間に合った。', 'Good for you! Do you commute every day?'), *FILLER[10:]], [BARELY], DECLINE),
]


async def main(label, repeats):
    settings = Settings()
    gate = asyncio.Semaphore(8)
    tools = [{'type': 'function', 'name': t['name'], 'description': t['description'], 'parameters': t['inputSchema']} for t in (capture_tool(), preference_tool())]
    async with AsyncOpenAI(api_key=settings.openai_api_key.get_secret_value(), timeout=45, max_retries=0) as api:
        async def run(case, attempt):
            name, pairs, wanted, reply = case
            messages = [{'role': 'user', 'content': "Let's practice English."}, {'role': 'assistant', 'content': "Sure! Say \"That's all for today.\" when you want to finish. How are things?"}]
            messages += [{'role': role, 'content': text} for pair in pairs for role, text in zip(('user', 'assistant'), pair)]
            messages.append({'role': 'user', 'content': "That's all for today."})
            words = ' '.join(text for text, _ in pairs)
            picked, saves, asked, tokens, invalid = [], 0, '', 0, 0
            row = {'case': name, 'attempt': attempt, 'wanted': len(wanted)}
            try:
                async with gate:
                    for _ in range(7):
                        response = await api.responses.create(model='gpt-6-luna', instructions=INSTRUCTIONS, input=messages, tools=tools, max_output_tokens=1400, store=False)
                        tokens += response.usage.total_tokens
                        messages += response.output
                        calls = [item for item in response.output if item.type == 'function_call']
                        if not calls:
                            if saves or asked:
                                break
                            asked = response.output_text or '(empty)'
                            words += ' ' + reply
                            messages.append({'role': 'user', 'content': reply})
                            continue
                        for call in calls:
                            if call.name == 'get_capture_preferences':
                                result = {'enabled': True, 'guidance': preference_guidance(True)}
                            else:
                                try:
                                    items = ConversationCapture.model_validate_json(call.arguments).items
                                    saves += 1
                                    picked += [item.model_dump() for item in items]
                                    result = {'status': 'completed', 'saved': len(items), 'duplicates': 0}
                                except ValueError:
                                    invalid += 1
                                    result = {'error': 'Invalid items. Correct them and call again.'}
                            messages.append({'type': 'function_call_output', 'call_id': call.call_id, 'output': json.dumps(result, ensure_ascii=False)})
            except Exception as error:
                return row | {'error': type(error).__name__}
            found = [any(re.search(p, item['english'], re.I) for item in picked) for p in wanted]
            good = sum(any(re.search(p, item['english'], re.I) for p in wanted) for item in picked)
            return row | {'found': sum(found), 'picked': len(picked), 'good': good, 'saves': saves, 'invalid': invalid, 'asked': asked, 'tokens': tokens,
                          'grounded': all(re.sub(r'\s', '', item['user_expression']) in re.sub(r'\s', '', words) for item in picked),
                          'items': [{k: item[k] for k in ('english', 'japanese', 'reason', 'user_expression')} for item in picked]}
        rows = await asyncio.gather(*(run(case, n) for case in CASES for n in range(repeats)))
    ok = [row for row in rows if 'error' not in row]
    total = {k: sum(row[k] for row in ok) for k in ('wanted', 'found', 'picked', 'good', 'invalid', 'tokens')}
    total |= {'runs': len(rows), 'errors': len(rows) - len(ok), 'missed': total['wanted'] - total['found'], 'unwanted': total['picked'] - total['good'],
              'perfect': sum(r['found'] == r['wanted'] and r['good'] == r['picked'] for r in ok), 'not_saved_once': sum(r['saves'] != 1 for r in ok), 'not_grounded': sum(not r['grounded'] for r in ok)}
    out = Path('exports/capture-selection')
    out.mkdir(parents=True, exist_ok=True)
    (out / f'{label}.json').write_text(json.dumps({'total': total, 'rows': rows}, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps(total))
    for name, *_ in CASES:
        mine = [r for r in rows if r['case'] == name]
        print(f'\n{name}: ' + ' | '.join(r.get('error') or f"{r['found']}/{r['wanted']} extra {r['picked'] - r['good']}{' asked' if r['asked'] else ''}{'' if r['saves'] == 1 else ' saves=' + str(r['saves'])}" for r in mine))
        for text in sorted({f"{i['user_expression']} -> {i['english']}" for r in mine for i in r.get('items', [])}):
            print('   ', text)


if __name__ == '__main__':
    asyncio.run(main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 3))
