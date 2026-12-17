"""English-to-English cards: the recall task, materials and voice feedback are written in English."""
import json
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.cloud import QueuedCardInput
from app.japanese_prompt import ENGLISH_PROMPT, EnglishPromptResult
from app.phrases import ConfirmedMaterials, MaterialsRequest, ai_metrics
from app.prompts import ENGLISH_ONLY, prompt_for
from app.voice import CompactAssessment, is_english_task, outcome
from tests.test_compact_materials import FIXTURES, compact_from, response
from tests.test_phrases import client_for

TASKS=['Tell your friend you changed your mind and no longer need help.',
    'Cancel your request to a coworker because you found the file yourself.',
    'Tell your sister to forget your question because you will look it up later.',
    'Take back what you asked the waiter, since you already have a fork.',
    'Tell your classmate to forget it because the teacher already answered.']

def english_wire():
    wire=compact_from(FIXTURES[0]['materials'])
    wire['sentence_prompt']='Tell someone you no longer need what you just asked for.'
    for item,task in zip(wire['variations'],TASKS):item['prompt']=task
    for index,item in enumerate(wire['conversations']):
        item['context']=['At a shop, a clerk is checking for a size.','At home, your dad starts looking for a charger.'][index]
        item['prompt']=['Tell the clerk to stop looking because you will buy another one.','Tell your dad to stop because you found the charger.'][index]
    wire['explanation']='A light way to withdraw a request you just made.'
    return wire

def test_english_prompt_endpoint_uses_its_own_prompt_and_returns_only_english(monkeypatch):
    calls=[]
    def handler(request):
        body=json.loads(request.content);calls.append(body)
        assert body['instructions']==ENGLISH_PROMPT and set(body['text']['format']['schema']['properties'])=={'prompt','explanation'}
        return response({'prompt':'Tell a friend your plans changed and you stayed home in the end.','explanation':'Talks about how things turned out.'})
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics)
    try:r=client_for(monkeypatch,handler).post('/api/v1/phrases/english-prompt',json={'english':'I ended up staying home.'})
    finally:ai_metrics.reset(token)
    assert r.status_code==200 and len(calls)==1 and r.json()['prompt'].startswith('Tell a friend')
    assert metrics['prompt_version']=='english_prompt_v4'

def test_english_prompt_never_reveals_the_answer_or_uses_japanese(monkeypatch):
    client=client_for(monkeypatch,lambda request:response({'prompt':'Say: I ended up staying home.','explanation':'Outcome.'}))
    assert client.post('/api/v1/phrases/english-prompt',json={'english':'I ended up staying home.'}).status_code==502
    with pytest.raises(ValidationError):EnglishPromptResult(prompt='結局家にいたと伝える。',explanation='bad')

def test_english_only_materials_are_marked_and_use_the_override(monkeypatch):
    calls=[]
    def handler(request):
        body=json.loads(request.content);calls.append(body)
        assert body['instructions'].endswith(ENGLISH_ONLY) and json.loads(body['input'])['prompt_language']=='en'
        return response(english_wire())
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics)
    try:
        r=client_for(monkeypatch,handler,ai_compact_materials=True).post('/api/v1/phrases/materials',json={'japanese':'Tell someone you no longer need what you asked for.','english':'Actually, never mind.','prompt_language':'en'})
    finally:ai_metrics.reset(token)
    assert r.status_code==200 and len(calls)==1 and r.json()['promptLanguage']=='en'
    assert ConfirmedMaterials.model_validate(r.json()).promptLanguage=='en'
    assert metrics['prompt_version']=='exercise_v15_compact+english_only_v4'

def test_english_only_materials_reject_japanese_prompts(monkeypatch):
    wire=english_wire();wire['variations'][2]['prompt']='やめておくと伝える。'
    r=client_for(monkeypatch,lambda request:response(wire),ai_compact_materials=True).post('/api/v1/phrases/materials',json={'japanese':'Tell someone you no longer need it.','english':'Actually, never mind.','prompt_language':'en'})
    assert r.status_code==502

def test_japanese_cards_are_unchanged():
    assert 'prompt_language' not in MaterialsRequest(japanese='やっぱりいいや',english='Actually, never mind.').model_dump()
    assert prompt_for('compact_materials')[1]+ENGLISH_ONLY==prompt_for('compact_materials_en')[1]
    card=QueuedCardInput(id=uuid4(),generation_id=uuid4(),japanese='やっぱりいいや',english='Actually, never mind.')
    assert 'prompt_language' not in card.model_dump(exclude_none=True)
    assert QueuedCardInput(id=uuid4(),generation_id=uuid4(),japanese='Take it back.',english='Never mind.',prompt_language='en').model_dump(exclude_none=True)['prompt_language']=='en'

def test_voice_feedback_follows_the_task_language():
    assert is_english_task({'prompt':'Tell a friend you stayed home.','context':''})
    assert not is_english_task({'prompt':'結局家にいたと伝える。','context':''})
    english=outcome(CompactAssessment(m='i',g='c',t='y').expand(),english=True)
    assert english['mistake']=="This isn't what the task asks you to say." and english['feedback'].isascii()
    assert outcome(CompactAssessment(m='c',g='c',t='y').expand(),english=True)['feedback']=='Meaning, grammar and the target expression are all right.'
    assert CompactAssessment(m='i',g='c',t='y',r='You said you went, but the task says you did not go.').r
    with pytest.raises(ValidationError):CompactAssessment(m='i',g='c',t='y',r='長'*33)

def test_paraphrase_prompt_uses_its_own_prompt_and_hides_the_answer(monkeypatch):
    from app.japanese_prompt import PARAPHRASE_PROMPT
    calls=[]
    def handler(request):
        body=json.loads(request.content);calls.append(body)
        assert body['instructions']==PARAPHRASE_PROMPT
        return response({'prompt':'Rephrase: "In the end, I didn\'t go out. I just stayed at home."','explanation':'The original stresses an unplanned result.'})
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics)
    try:r=client_for(monkeypatch,handler).post('/api/v1/phrases/english-prompt',json={'english':'I ended up staying home.','prompt_language':'paraphrase'})
    finally:ai_metrics.reset(token)
    assert r.status_code==200 and len(calls)==1 and r.json()['prompt'].startswith('Rephrase:')
    assert metrics['prompt_version']=='paraphrase_prompt_v5'
    leak=client_for(monkeypatch,lambda request:response({'prompt':'Rephrase: "I ended up staying home."','explanation':'x'}))
    assert leak.post('/api/v1/phrases/english-prompt',json={'english':'I ended up staying home.','prompt_language':'paraphrase'}).status_code==502

def test_paraphrase_materials_are_marked_and_use_both_overrides(monkeypatch):
    from app.prompts import PARAPHRASE_ONLY
    def handler(request):
        body=json.loads(request.content)
        assert body['instructions'].endswith(ENGLISH_ONLY+PARAPHRASE_ONLY)
        return response(english_wire())
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics)
    try:r=client_for(monkeypatch,handler,ai_compact_materials=True).post('/api/v1/phrases/materials',json={'japanese':'Rephrase: "Forget what I asked."','english':'Actually, never mind.','prompt_language':'paraphrase'})
    finally:ai_metrics.reset(token)
    assert r.status_code==200 and r.json()['promptLanguage']=='paraphrase'
    assert metrics['prompt_version']=='exercise_v15_compact+english_only_v4+paraphrase_only_v6'
    assert QueuedCardInput(id=uuid4(),generation_id=uuid4(),japanese='Rephrase: "x"',english='Never mind.',prompt_language='paraphrase').prompt_language=='paraphrase'

def test_paraphrase_level_reaches_the_prompt_materials_and_saved_job(monkeypatch):
    from app.prompts import PARAPHRASE_LEVELS
    def handler(request):
        body=json.loads(request.content)
        assert body['instructions'].endswith(PARAPHRASE_LEVELS['c1']+'\n') and 'IELTS' in body['instructions']
        return response({'prompt':'Rephrase: "A rise in car ownership has worsened air in many cities."','explanation':'Stresses cause and effect.'})
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics)
    try:r=client_for(monkeypatch,handler).post('/api/v1/phrases/english-prompt',json={'english':'Car ownership has led to poorer air.','prompt_language':'paraphrase','paraphrase_level':'c1'})
    finally:ai_metrics.reset(token)
    assert r.status_code==200 and metrics['prompt_version']=='paraphrase_prompt_v5+paraphrase_level_v5:c1'
    def materials(request):
        body=json.loads(request.content)
        assert body['instructions'].endswith(PARAPHRASE_LEVELS['b2']+'\n')
        return response(english_wire())
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics)
    try:r=client_for(monkeypatch,materials,ai_compact_materials=True).post('/api/v1/phrases/materials',json={'japanese':'Rephrase: "Forget what I asked."','english':'Actually, never mind.','prompt_language':'paraphrase','paraphrase_level':'b2'})
    finally:ai_metrics.reset(token)
    assert r.status_code==200 and r.json()['paraphraseLevel']=='b2' and metrics['prompt_version'].endswith('+paraphrase_level_v5:b2')
    saved=QueuedCardInput(id=uuid4(),generation_id=uuid4(),japanese='Rephrase: "x"',english='Never mind.',prompt_language='paraphrase',paraphrase_level='c1').model_dump(exclude_none=True)
    assert saved['paraphrase_level']=='c1'
    assert 'paraphrase_level' not in QueuedCardInput(id=uuid4(),generation_id=uuid4(),japanese='やめる',english='Never mind.').model_dump(exclude_none=True)

def test_level_is_ignored_for_non_paraphrase_cards(monkeypatch):
    def handler(request):
        assert 'PARAPHRASE LEVEL' not in json.loads(request.content)['instructions']
        return response({'prompt':'Tell a friend you stayed home in the end.','explanation':'Outcome.'})
    assert client_for(monkeypatch,handler).post('/api/v1/phrases/english-prompt',json={'english':'I ended up staying home.','paraphrase_level':'c1'}).status_code==200

def test_paraphrase_levels_upgrade_plain_words_into_the_target():
    from app.prompts import prompt_for
    for level in ('b1','b2','c1'):
        for operation in ('reverse_paraphrase','compact_materials_paraphrase'):
            version,text=prompt_for(f'{operation}@{level}')
            assert 'WORD UPGRADE' in text and 'plainest common words' in text and version.endswith(f'paraphrase_level_v5:{level}')

def test_single_word_cards_ask_for_the_word_from_a_plain_definition(monkeypatch):
    from app.japanese_prompt import ENGLISH_PROMPT,PARAPHRASE_PROMPT
    from app.prompts import prompt_for
    for text in (ENGLISH_PROMPT,PARAPHRASE_PROMPT,prompt_for('compact_materials_en')[1],prompt_for('compact_materials_paraphrase@c1')[1]):
        assert 'Say the word that means:' in text
    client=client_for(monkeypatch,lambda request:response({'prompt':'Say the word that means: "extremely important, because what happens next depends on it (formal)"','explanation':'crucial for/to: Sleep is crucial for memory.'}))
    r=client.post('/api/v1/phrases/english-prompt',json={'english':'crucial','prompt_language':'paraphrase','paraphrase_level':'c1'})
    assert r.status_code==200 and r.json()['prompt'].startswith('Say the word that means:')
    leak=client_for(monkeypatch,lambda request:response({'prompt':'Say the word that means: "crucial, very important"','explanation':'x'}))
    assert leak.post('/api/v1/phrases/english-prompt',json={'english':'crucial'}).status_code==502

SET={'base':'show','options':[
    {'word':'indicate','nuance':'data or evidence points to something','example':'The results indicate that prices will rise.','source':'The results show that prices will rise.'},
    {'word':'reveal','nuance':'something hidden becomes known','example':'The survey revealed a gap nobody expected.','source':'The survey showed a gap nobody expected.'},
    {'word':'demonstrate','nuance':'prove clearly with evidence or action','example':'This study demonstrates the need for change.','source':'This study shows the need for change.'}]}

def test_paraphrase_set_returns_checked_candidates(monkeypatch):
    from app.japanese_prompt import PARAPHRASE_SET_PROMPT
    def handler(request):
        body=json.loads(request.content)
        assert body['instructions'].startswith(PARAPHRASE_SET_PROMPT) and 'LEVEL C1' in body['instructions']
        return response(SET)
    metrics={'calls':0,'input':0,'output':0};token=ai_metrics.set(metrics)
    try:r=client_for(monkeypatch,handler).post('/api/v1/phrases/paraphrase-set',json={'english':'show','paraphrase_level':'c1'})
    finally:ai_metrics.reset(token)
    assert r.status_code==200 and [o['word'] for o in r.json()['options']]==['indicate','reveal','demonstrate']
    assert metrics['prompt_version']=='paraphrase_set_v3+paraphrase_level_v5:c1'

def test_paraphrase_set_rejects_sources_that_reveal_a_candidate(monkeypatch):
    import copy
    bad=copy.deepcopy(SET);bad['options'][1]['source']='The survey revealed a gap nobody expected.'
    assert client_for(monkeypatch,lambda request:response(bad)).post('/api/v1/phrases/paraphrase-set',json={'english':'show'}).status_code==502
    nobase=copy.deepcopy(SET);nobase['options'][0]['source']='The results suggest that prices will rise.'
    assert client_for(monkeypatch,lambda request:response(nobase)).post('/api/v1/phrases/paraphrase-set',json={'english':'show'}).status_code==502

def set_wire():
    wire=english_wire()
    tasks=['Rephrase: "The figures show that sales fell."','Rephrase: "Early data show a rise in demand."','Rephrase: "Tests show the water is safe."','Rephrase: "Surveys show that people want change."','Rephrase: "The trend shows slower growth."']
    for item,task in zip(wire['variations'],tasks):item['prompt']=task
    for index,item in enumerate(wire['conversations']):item['prompt']=['Rephrase: "The numbers show a problem."','Rephrase: "Research shows that sleep helps."'][index]
    return wire

def test_set_card_materials_must_use_the_base_word(monkeypatch):
    from app.prompts import PARAPHRASE_SET_CARD
    def handler(request):
        body=json.loads(request.content)
        assert body['instructions'].endswith(PARAPHRASE_SET_CARD) and json.loads(body['input'])['paraphrase_base']=='show'
        return response(set_wire())
    body={'japanese':'Rephrase: "The results show that prices will rise."','english':'Actually, never mind.','prompt_language':'paraphrase','paraphrase_level':'c1','paraphrase_base':'show','paraphrase_siblings':['reveal','demonstrate']}
    r=client_for(monkeypatch,handler,ai_compact_materials=True).post('/api/v1/phrases/materials',json=body)
    assert r.status_code==200 and r.json()['paraphraseBase']=='show'
    assert client_for(monkeypatch,lambda request:response(english_wire()),ai_compact_materials=True).post('/api/v1/phrases/materials',json=body).status_code==502
    saved=QueuedCardInput(id=uuid4(),generation_id=uuid4(),japanese='Rephrase: "x shows y"',english='x indicates y',prompt_language='paraphrase',paraphrase_base='show',paraphrase_siblings=['reveal']).model_dump(exclude_none=True)
    assert saved['paraphrase_base']=='show' and saved['paraphrase_siblings']==['reveal']

def test_cut_rephrase_prompts_are_closed_not_rejected():
    from app.phrases import close_rephrase
    assert close_rephrase('Rephrase: "Early intervention is very important to preventing problems:')=='Rephrase: "Early intervention is very important to preventing problems"'
    assert close_rephrase('Rephrase: "Fine."')=='Rephrase: "Fine."'
    assert close_rephrase('Tell a friend you stayed home.')=='Tell a friend you stayed home.'
    long='Rephrase: "'+'a'*89
    assert len(long)==100 and len(close_rephrase(long))==100 and close_rephrase(long).endswith('"')
