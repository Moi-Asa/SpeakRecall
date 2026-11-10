"""Anonymous, bounded voice trial; database reservations survive server restarts."""
import hashlib
import hmac
import time
from types import SimpleNamespace
from uuid import UUID

from fastapi import Request
from pydantic import BaseModel, ConfigDict, Field

from app.phrases import failure
from app.voice import VoiceService, EvaluationInput, bounded_body, MAX_AUDIO_BYTES, RESERVE_MICROUSD


class DemoQuestion(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    prompt: str = Field(min_length=1, max_length=300)
    reference: str = Field(min_length=1, max_length=300)
    target: str = Field(default='', max_length=100)
    forms: list[str] = Field(default_factory=list, max_length=5)
    practice_type: str = Field(default='pattern', max_length=20)
    context: str = Field(default='', max_length=300)
    partner: str = Field(default='', max_length=300)


class DemoEvaluation(EvaluationInput):
    question: DemoQuestion


class DemoVoiceService(VoiceService):
    def __init__(self, settings, cloud, q=None):
        super().__init__(settings, cloud)
        self.q = q

    async def card_question(self, *_):
        return self.q or {'prompt':'English speaking trial','reference':'','target':'','forms':[],'practice_type':'pattern'}

    async def reserve(self, user, request_id, operation, digest):
        return await self.cloud.rpc('speakrecall_begin_demo_voice', {
            'p_actor':user.id, 'p_id':str(request_id), 'p_operation':operation,
            'p_hash':digest, 'p_reserve':RESERVE_MICROUSD,
            'p_budget':self.settings.voice_monthly_budget_microusd})

    async def finish(self, request_id, status, started, metrics):
        try:
            await self.cloud.rest('PATCH', f'voice_demo_requests?id=eq.{request_id}', body={
                'status':status, 'duration_ms':round((time.monotonic()-started)*1000), **metrics})
        except Exception:
            pass


def register_demo_voice(app, settings, cloud):
    def actor(request):
        if not (settings.voice_enabled and settings.voice_demo_enabled and settings.supabase_configured and
                settings.openai_api_key.get_secret_value() and settings.voice_monthly_budget_microusd > 0):
            raise failure(403,'voice_demo_disabled','音声デモは準備中です。')
        # Do not trust a client-supplied forwarded header or device ID for quota identity.
        address = request.client.host if request.client else 'unknown'
        digest = hmac.new(settings.supabase_service_role_key.get_secret_value().encode(),
                          ('voice-demo:'+address).encode(), hashlib.sha256).hexdigest()
        return SimpleNamespace(id=digest)

    @app.get('/api/v1/demo/voice/access')
    async def access(request: Request):
        actor(request)
        return {'enabled':True,'reason':None,'max_seconds':15,'daily_operations':6}

    @app.post('/api/v1/demo/voice/transcriptions/{request_id}')
    async def transcribe(request_id: UUID, request: Request):
        user=actor(request)
        if request.headers.get('content-type','').split(';')[0]!='audio/wav':
            raise failure(415,'invalid_audio','WAV音声を送信してください。')
        data=await bounded_body(request,MAX_AUDIO_BYTES)
        return await DemoVoiceService(settings,cloud).transcribe(user,request_id,request_id,'demo',data)

    @app.post('/api/v1/demo/voice/evaluations')
    async def evaluate(request: Request):
        user=actor(request)
        try:
            value=DemoEvaluation.model_validate_json(await bounded_body(request,10000))
            if any(len(form)>100 for form in value.question.forms):raise ValueError()
        except ValueError:
            raise failure(422,'invalid_answer','問題と回答を確認してください。') from None
        return await DemoVoiceService(settings,cloud,value.question.model_dump()).evaluate(user,value.request_id,value)
