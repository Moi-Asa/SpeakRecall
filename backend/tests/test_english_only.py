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
    assert metrics['prompt_version']=='english_prompt_v1'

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
    assert metrics['prompt_version']=='exercise_v15_compact+english_only_v1'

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
