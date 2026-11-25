import asyncio
import io
import wave
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.config import Settings
from app.cloud import CloudUser
from app.voice import Assessment,EvaluationInput,VoiceService,CompactAssessment,outcome,question,wav_seconds,canonical_audio

def config():return Settings(_env_file=None,voice_enabled=True,voice_monthly_budget_microusd=1000000,openai_api_key='test')
def wav(seconds=1,rate=16000):
    value=io.BytesIO()
    with wave.open(value,'wb') as audio:audio.setnchannels(1);audio.setsampwidth(2);audio.setframerate(rate);audio.writeframes(b'\xe8\x03'*int(seconds*rate))
    return value.getvalue()
def assessment(**values):return Assessment(meaning='correct',grammar='correct',target='used',confidence='high',feedback='自然に言えています。',**values)

@pytest.mark.parametrize('meaning,grammar,target,confidence,expected',[
 ('correct','correct','used','high','recalled'),('correct','correct','missing','high','not_yet'),
 ('correct','needs_work','used','high','not_yet'),('incorrect','correct','used','high','not_yet'),
 ('correct','correct','used','low',None),('uncertain','correct','used','high',None),('correct','correct','uncertain','high',None),
])
def test_meaning_and_target_are_separate_and_uncertainty_never_becomes_not_yet(meaning,grammar,target,confidence,expected):
    result=outcome(Assessment(meaning=meaning,grammar=grammar,target=target,confidence=confidence,feedback='確認してください。'))
    assert result['recommended_rating']==expected
    if target=='missing':assert result['meaning']=='correct' and result['label']=='Good'

def test_audio_is_validated_on_server_not_client_duration():
    assert wav_seconds(wav())==1
    for invalid in [b'not audio',wav(31),wav(1,44100),wav()[:-10]]:
        with pytest.raises(HTTPException):wav_seconds(invalid)

def test_only_validated_pcm_is_forwarded_without_metadata_or_trailing_payload():
    original=wav();canonical,seconds=canonical_audio(original+b'private-metadata-or-other-audio')
    assert canonical==original and seconds==1

def test_questions_only_resolve_saved_card_answers():
    card={'id':str(uuid4()),'japanese':'結局家にいた','english':'I ended up staying home.','materials':{'targetExpression':'end up + -ing','target_forms':['end up'],'variations':[{'question_id':'a1','prompt':'結局待った','reference':'I ended up waiting.'}]}}
    assert question(card,card['id']+'-a1')['reference']=='I ended up waiting.'
    assert question(card,card['id']+'-sentence')['reference']==card['english']
    card['materials']['variations'][0]['question_id']=None
    assert question(card,card['id']+'-variation-0')['reference']=='I ended up waiting.'
    with pytest.raises(HTTPException):question(card,str(uuid4())+'-a1')
    with pytest.raises(HTTPException):question(card,card['id']+'-not-saved')

class Cloud:
    def __init__(self,error=None):self.calls=[];self.error=error
    async def rpc(self,name,body,**kwargs):
        self.calls.append((name,body))
        return {'enabled':True} if name.endswith('_access') else {'error':self.error} if self.error else {'allowed':True}
    async def rest(self,*args,**kwargs):self.calls.append((args,kwargs))

def test_duplicate_provider_calls_are_blocked_and_no_transcripts_are_logged():
    async def run():
        cloud=Cloud();service=VoiceService(config(),cloud);user=CloudUser(str(uuid4()),'test');id=uuid4();count=0
        async def provider(metrics):
            nonlocal count
            count+=1;metrics.update(input_tokens=5,output_tokens=7);return {'transcript':'test-private-answer'}
        one=await service.perform(user,id,'transcribe',b'payload',provider)
        two=await service.perform(user,id,'transcribe',b'payload',provider)
        assert one==two and count==1
        assert 'test-private-answer' not in str(cloud.calls)
        with pytest.raises(HTTPException):await service.perform(user,id,'transcribe',b'changed',provider)
    asyncio.run(run())

@pytest.mark.parametrize('error',['voice_pro_required','voice_budget','voice_quota','voice_recording_quota','voice_rate_limit','voice_request_used'])
def test_limits_block_before_any_provider_cost(error):
    async def run():
        service=VoiceService(config(),Cloud(error));user=CloudUser(str(uuid4()),'test')
        async def forbidden(_metrics):raise AssertionError('No provider call allowed')
        with pytest.raises(HTTPException) as caught:await service.perform(user,uuid4(),'evaluate',b'payload',forbidden)
        assert caught.value.detail['code']==error
    asyncio.run(run())

def test_each_operation_reserves_its_own_ceiling():
    async def run():
        cloud=Cloud();service=VoiceService(config(),cloud);user=CloudUser(str(uuid4()),'test')
        async def provider(_metrics):return {}
        for operation in ('transcribe','evaluate'):await service.perform(user,uuid4(),operation,b'payload',provider)
        reserved={body['p_operation']:body['p_reserve'] for name,body in cloud.calls if name=='speakrecall_begin_voice'}
        assert reserved=={'transcribe':1200,'evaluate':1100}
    asyncio.run(run())

def test_provider_timeout_is_charged_once_and_no_unbounded_retries():
    async def run():
        cloud=Cloud();service=VoiceService(config(),cloud);user=CloudUser(str(uuid4()),'test')
        async def timeout(_metrics):raise TimeoutError('private provider body')
        with pytest.raises(HTTPException) as caught:await service.perform(user,uuid4(),'evaluate',b'payload',timeout)
        assert caught.value.detail['code']=='voice_provider_failed'
        assert 'private' not in str(caught.value.detail)
        assert cloud.calls[-1][1]['body']['status']=='failed'
    asyncio.run(run())

def test_exact_paraphrase_target_example_and_missing_target_claim(monkeypatch):
    from app import voice
    async def run():
        service=VoiceService(config(),Cloud());user=CloudUser(str(uuid4()),'test')
        async def saved(*args):return {'prompt':'結局家にいた','reference':'I ended up staying home.','target':'end up + -ing','forms':['end up'],'practice_type':'pattern'}
        service.card_question=saved
        class Client:
            def __init__(self,**kwargs):self.responses=self;assert kwargs['max_retries']==0
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            async def parse(self,**kwargs):
                assert kwargs['store'] is False
                assert kwargs['max_output_tokens']==256
                assert kwargs['text_format'] is CompactAssessment
                return SimpleNamespace(status='completed',output_parsed=CompactAssessment(m='c',g='c',t='y'),usage=None)
        monkeypatch.setattr(voice,'AsyncOpenAI',Client)
        result=await service.evaluate(user,uuid4(),EvaluationInput(request_id=uuid4(),exercise_id='original',transcript='I stayed home in the end.'))
        assert result['meaning']=='correct' and result['recommended_rating'] is None and result['target']=='uncertain'
    asyncio.run(run())

def test_routes_authenticate_and_check_pro_before_upload_or_provider(monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import create_app
    from app.cloud import SupabaseGateway
    async def user(self,request):
        if request.headers.get('Authorization')!='Bearer test':raise HTTPException(401)
        return CloudUser(str(uuid4()),'test')
    async def rpc(self,*args,**kwargs):return {'enabled':False}
    monkeypatch.setattr(SupabaseGateway,'user',user);monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    client=TestClient(create_app(config()));path=f'/api/v1/cards/{uuid4()}/voice/transcriptions/{uuid4()}?exercise_id=original'
    assert client.post(path,content=b'fake').status_code==401
    assert client.post(path,headers={'Authorization':'Bearer test'},content=b'fake').status_code==403
    assert client.get('/api/v1/review/voice/access',headers={'Authorization':'Bearer test'}).json()['enabled'] is False

def test_empty_and_long_text_payloads_are_rejected_without_ai(monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import create_app
    from app.cloud import SupabaseGateway
    async def user(self,request):return CloudUser(str(uuid4()),'test')
    async def rpc(self,*args,**kwargs):return {'enabled':True}
    monkeypatch.setattr(SupabaseGateway,'user',user);monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    client=TestClient(create_app(config()));path=f'/api/v1/cards/{uuid4()}/voice/evaluations'
    for answer in ['', 'x'*501]:
        assert client.post(path,json={'request_id':str(uuid4()),'exercise_id':'original','transcript':answer}).status_code==422
    assert client.post(path,content=b'x'*4001).status_code==413

def test_audio_bytes_limits_and_formats_are_checked_without_ai(monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import create_app
    from app.cloud import SupabaseGateway
    async def user(self,request):return CloudUser(str(uuid4()),'test')
    async def rpc(self,*args,**kwargs):return {'enabled':True}
    monkeypatch.setattr(SupabaseGateway,'user',user);monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    client=TestClient(create_app(config()));path=f'/api/v1/cards/{uuid4()}/voice/transcriptions/{uuid4()}?exercise_id=original'
    assert client.post(path,content=b'fake',headers={'Content-Type':'audio/mpeg'}).status_code==415
    assert client.post(path,content=b'x'*1000001,headers={'Content-Type':'audio/wav'}).status_code==413
    assert client.post(path,content=b'fake',headers={'Content-Type':'audio/wav'}).status_code==422

@pytest.mark.parametrize('codes,label,rating',[
 (('c','c','y'),'Perfect','recalled'),
 (('c','c','n'),'Good','not_yet'),
 (('c','n','y'),'Good','not_yet'),
 (('i','c','y'),'Bad','not_yet'),
 (('u','n','n'),'判定不能',None),
 (('c','c','a'),'Perfect','recalled'),
])
def test_compact_codes_produce_three_grades_without_guessing(codes,label,rating):
    result=outcome(CompactAssessment(m=codes[0],g=codes[1],t=codes[2]).expand())
    assert result['label']==label
    assert result['recommended_rating']==rating
    assert result['feedback']

def test_bad_explains_one_concrete_mismatch_and_action_without_changing_rating():
    result=outcome(CompactAssessment(m='i',g='c',t='y',
        r='働いていた、という肯定の意味です。',
        a="否定形の「didn't use to work」にしましょう。").expand())
    assert result['label']=='Bad' and result['recommended_rating']=='not_yet'
    assert '肯定' in result['mistake'] and "didn't use to work" in result['improvement']
    assert len(result['feedback'])<=100

@pytest.mark.parametrize('codes',[('c','c','y'),('c','n','n'),('u','c','n'),('i','u','n')])
def test_non_bad_and_uncertain_never_display_generated_corrections(codes):
    result=outcome(CompactAssessment(m=codes[0],g=codes[1],t=codes[2],r='誤った指摘',a='不要な修正').expand())
    assert result['label']!='Bad'
    assert result['mistake']==result['improvement']==''
    assert '誤った指摘' not in result['feedback']

def test_missing_bad_details_have_a_short_actionable_fallback():
    result=outcome(CompactAssessment(m='i',g='c',t='n').expand())
    assert result['mistake'] and '言い直' in result['improvement']
    assert len(result['feedback'])<=100

def test_good_returns_concise_nuance_of_the_learners_answer():
    value=CompactAssessment(m='c',g='c',t='n',n='最終的には家にいた、と結果に焦点を当てた言い方です。').expand()
    result=outcome(value)
    assert result['label']=='Good' and result['recommended_rating']=='not_yet'
    assert result['nuance']==result['feedback']==value.nuance
    assert result['mistake']==result['improvement']==''

@pytest.mark.parametrize('codes',[('c','c','y'),('i','c','n'),('c','u','n')])
def test_nuance_is_not_shown_for_perfect_bad_or_uncertain(codes):
    result=outcome(CompactAssessment(m=codes[0],g=codes[1],t=codes[2],n='この説明は表示しない。').expand())
    assert result['nuance']=='' and 'この説明は表示しない' not in result['feedback']

def test_reconciled_perfect_discards_good_nuance_and_legacy_good_keeps_feedback():
    from app.voice import reconcile_target
    value=CompactAssessment(m='c',g='c',t='n',n='不要な説明').expand()
    fixed=reconcile_target(value,{'target':'used to','forms':['used to'],'practice_type':'pattern'},"I didn't use to work.")
    result=outcome(fixed)
    assert result['label']=='Perfect' and result['nuance']==''
    legacy=outcome(CompactAssessment(m='c',g='n',t='n').expand())
    assert legacy['label']=='Good' and legacy['feedback'] and not legacy['nuance']

def test_nuance_is_bounded_and_single_line():
    from pydantic import ValidationError
    with pytest.raises(ValidationError):CompactAssessment(m='c',g='c',t='n',n='長'*61)
    assert CompactAssessment(m='c',g='c',t='n',n='結果を\n強調します。').expand().nuance=='結果を 強調します。'

def test_feedback_is_bounded_and_normalized_to_short_lines():
    from pydantic import ValidationError
    for field,limit in [('r',32),('a',48)]:
        with pytest.raises(ValidationError):CompactAssessment(m='i',g='c',t='n',**{field:'長'*(limit+1)})
    value=CompactAssessment(m='i',g='c',t='n',r='肯定に\nなっています。',a='否定に  直しましょう。').expand()
    assert '\n' not in value.mistake and '  ' not in value.improvement

def test_bad_feedback_uses_one_luna_call_and_never_enters_persistent_metrics(monkeypatch):
    from app import voice
    async def run():
        cloud=Cloud();service=VoiceService(config(),cloud);user=CloudUser(str(uuid4()),'test');calls=[]
        async def saved(*args):return {'prompt':'以前は働いていなかった','reference':"I didn't use to work.",'target':'used to','forms':['used to'],'practice_type':'pattern'}
        service.card_question=saved
        class Client:
            def __init__(self,**kwargs):self.responses=self;assert kwargs['max_retries']==0
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            async def parse(self,**kwargs):
                calls.append(kwargs)
                assert kwargs['model']=='gpt-6-luna' and kwargs['store'] is False
                return SimpleNamespace(status='completed',output_parsed=CompactAssessment(m='i',g='c',t='y',r='肯定になっています。',a="didn't use to work に直しましょう。"),usage=SimpleNamespace(input_tokens=500,output_tokens=60))
        monkeypatch.setattr(voice,'AsyncOpenAI',Client)
        value=EvaluationInput(request_id=uuid4(),exercise_id='original',transcript='I used to work.')
        result=await service.evaluate(user,uuid4(),value)
        assert result['label']=='Bad' and result['mistake']=='肯定になっています。'
        assert "didn't use to work" in result['improvement'] and len(calls)==1
        assert '肯定になっています' not in str(cloud.calls) and 'I used to work.' not in str(cloud.calls)
        assert cloud.calls[-1][1]['body']['output_tokens']==60
    asyncio.run(run())

def test_negative_used_to_keeps_valid_target_without_accepting_be_used_to():
    from app.target_matching import matches_target
    assert matches_target("I didn't use to work.",['used to'],flexible=True)
    assert matches_target('Did you use to work?', ['used to'],flexible=True)
    assert not matches_target("I didn't work.",['used to'],flexible=True)
    assert not matches_target("I didn't use to work.",['used to'],flexible=False)

@pytest.mark.parametrize('answer,form,kind,codes,label',[
 ("I didn't use to work.",'used to','pattern',('c','c','n'),'Perfect'),
 ('No way!','no way','expression',('c','c','u'),'Perfect'),
 ('No way!','no way','expression',('u','c','u'),'判定不能'),
 ('I use to worked.','used to','pattern',('c','n','n'),'Good'),
 ('I used to work.','used to','pattern',('i','c','y'),'Bad'),
 ('I worked before.','used to','pattern',('c','c','n'),'Good'),
])
def test_target_reconciliation_never_overrides_meaning_or_grammar(answer,form,kind,codes,label):
    from app.voice import reconcile_target
    q={'target':form,'forms':[form],'practice_type':kind}
    value=CompactAssessment(m=codes[0],g=codes[1],t=codes[2]).expand()
    assert outcome(reconcile_target(value,q,answer))['label']==label

def test_fifteen_second_cap_and_silent_edges_are_not_sent():
    assert wav_seconds(wav(15))==15
    with pytest.raises(HTTPException):wav_seconds(wav(15.01))
    source=io.BytesIO()
    with wave.open(source,'wb') as audio:
        audio.setnchannels(1);audio.setsampwidth(2);audio.setframerate(16000)
        audio.writeframes(b'\0\0'*16000+b'\xe8\x03'*16000+b'\0\0'*16000)
    trimmed,seconds=canonical_audio(source.getvalue())
    assert 1.2<seconds<1.4 and len(trimmed)<len(source.getvalue())
    silent=io.BytesIO()
    with wave.open(silent,'wb') as audio:
        audio.setnchannels(1);audio.setsampwidth(2);audio.setframerate(16000);audio.writeframes(b'\0\0'*16000)
    with pytest.raises(HTTPException):canonical_audio(silent.getvalue())

def test_invalid_provider_key_records_safe_reason_without_provider_body():
    import httpx
    from openai import AuthenticationError
    async def run():
        cloud=Cloud();service=VoiceService(config(),cloud);user=CloudUser(str(uuid4()),'test')
        async def provider(_):
            raise AuthenticationError('private credential detail',response=httpx.Response(401,request=httpx.Request('POST','https://api.openai.com/v1/audio/transcriptions')),body={'code':'token_invalidated'})
        with pytest.raises(HTTPException) as caught:await service.perform(user,uuid4(),'transcribe',b'synthetic',provider)
        assert caught.value.detail['code']=='voice_provider_auth'
        assert cloud.calls[-1][1]['body']['error_code']=='provider_token_invalidated'
        assert 'private credential detail' not in str(cloud.calls)
    asyncio.run(run())
