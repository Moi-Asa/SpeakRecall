from app.learning_stats import saved_learning_stats
import asyncio
import time
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware
from pydantic import ValidationError

from app.apple import check_key as check_apple_key, revoke as revoke_apple
from app.config import Settings
from app.japanese_prompt import EnglishPromptRequest,EnglishPromptResult,JapanesePromptResult,ParaphraseSetRequest,ParaphraseSetResult
from app.phrases import generate_english_prompt,generate_japanese_prompt,generate_paraphrase_set
from app.cloud import SupabaseGateway, CardInput, ReviewInput, AttemptsInput, QueuedCardInput, AccountDeletionInput
from app.diagnostics import PROMPT_VERSION, failure_info, write_failure
from app.ai_cost import AiBudgetError, CostGuard, ai_api_key, reserve_text_amount, usage_fields
from app.phrases import (GenerateRequest, MaterialsRequest, PhraseSuggestion, ConfirmedMaterials,
    ExpressionSuggestions, UsageLimiter, failure, generate_suggestion, suggest_expressions,
    generate_materials, ai_metrics)
from app.phrases import ClassifyRequest, ClassificationProposal, classify_expression


def create_app(settings: Settings | None = None) -> FastAPI:
    settings=settings if settings is not None else Settings()
    @asynccontextmanager
    async def lifespan(app):
        task=None
        # Kept referenced until it ends; it never delays or stops the start.
        apple=asyncio.create_task(check_apple_key(settings)) if settings.environment=='production' and settings.apple_configured else None
        if settings.material_worker_enabled and settings.supabase_configured:
            from app.material_worker import consume
            task=asyncio.create_task(consume(settings))
        sweep=None
        if settings.app_store_enabled and settings.supabase_configured:
            from app.app_store import sweep_expired
            sweep=asyncio.create_task(sweep_expired(settings,cloud))
        try:yield
        finally:
            if sweep: sweep.cancel()
            if apple: apple.cancel()
            if task:
                task.cancel()
                with suppress(asyncio.CancelledError):await task
    app=FastAPI(lifespan=lifespan,title='SpeakRecall API',version='0.2.0',docs_url=None if settings.environment=='production' else '/docs',redoc_url=None if settings.environment=='production' else '/redoc',openapi_url=None if settings.environment=='production' else '/openapi.json')
    app.add_middleware(CORSMiddleware,allow_origins=settings.cors_origins,allow_credentials=False,
        allow_methods=['GET','POST','PUT','PATCH','DELETE'],allow_headers=['Accept','Content-Type','Authorization','X-Generation-Id'])
    cloud=SupabaseGateway(settings)
    from app.mcp import register_mcp
    register_mcp(app,settings,cloud)
    from app.voice import register_voice_routes
    register_voice_routes(app,settings,cloud)
    from app.demo_voice import register_demo_voice
    register_demo_voice(app,settings,cloud)
    from app.app_store import register_app_store
    register_app_store(app,settings,cloud)
    from app.signup_source import register_signup_source
    register_signup_source(app,settings,cloud)
    app.add_middleware(GZipMiddleware,minimum_size=1000)
    limiter=UsageLimiter(settings.ai_requests_per_hour)
    costs=CostGuard(settings,cloud)

    @app.get('/api/v1/health')
    def health(): return {'status':'healthy','service':'speakrecall-api'}

    @app.get('/api/v1/access')
    async def access(request: Request):
        user=await cloud.user(request,allow_deletion=True)
        return await cloud.access(user)

    @app.get('/api/v1/ready')
    async def ready():
        if settings.environment=='production':
            status=await cloud.rpc('speakrecall_alpha_status',{'p_user':'00000000-0000-0000-0000-000000000000'})
            if not status.get('private_enabled') and not settings.public_signup:raise failure(503,'alpha_not_configured','Not ready')
        return {'status':'ready'}

    @app.post('/api/v1/account/deletion-request')
    async def request_deletion(request: Request):
        user=await cloud.user(request,allow_deletion=True)
        await cloud.rpc('speakrecall_request_deletion',{},user=user)
        return {'status':'requested'}

    @app.post('/api/v1/account/delete')
    async def delete_account(request: Request, data: AccountDeletionInput):
        # Only the verified owner of the session, and even when access was revoked.
        user=await cloud.user(request,allow_deletion=True)
        apple='none'
        if user.apple_sub:
            apple='manual'
            if data.apple_code and settings.apple_configured:
                # Before the deletion: afterwards nobody could ask Apple again.
                await revoke_apple(settings,data.apple_code,user.apple_sub)
                apple='revoked'
        await cloud.delete_account(user)
        return {'status':'deleted','apple':apple}

    async def ai_request(request, payload, stage, provider, draft=False):
        if not settings.supabase_configured and settings.allow_local_ai:
            # Explicit opt-in for isolated local development/tests only; default is disabled.
            if not settings.openai_key('free'): raise failure(503,'ai_not_configured','AI生成の設定が必要です。')
            limiter.reserve()
            return await provider(payload,settings)
        user=await cloud.user(request)
        if not settings.ai_configured: raise failure(503,'ai_not_configured','AI生成の設定が必要です。')
        try: job=UUID(request.headers.get('X-Generation-Id',''))
        except ValueError: raise failure(422,'generation_id_required','新しいカード登録を開始してください。') from None
        model,effort=settings.ai_route(materials=stage!='suggest' and not isinstance(payload,ClassifyRequest))
        # The budget comes first, so a full budget never uses up a card from the monthly allowance.
        try:
            cost_id,_,key=await costs.reserve(user_id=user.id,feature=provider.__name__,model=model,
                amount=reserve_text_amount(settings,model,len(payload.model_dump_json()),3600))
        except AiBudgetError as error:
            raise failure(*error.response()) from None
        key_context=ai_api_key.set(key)
        try:
            try:
                request_id,reservation=await cloud.begin(user,job,stage,payload,**({'draft':True} if draft else {}))
            except BaseException:
                await asyncio.shield(costs.settle(cost_id,success=False,cost=0,usage={},error='not_started'))
                raise
            if reservation.get('cached'):
                await costs.settle(cost_id,success=True,cost=0,usage={},error='cached')
                return reservation['result']
            return await run_provider(request_id,cost_id,payload,stage,provider,model,effort)
        finally: ai_api_key.reset(key_context)

    async def run_provider(request_id,cost_id,payload,stage,provider,model,effort):
        metrics={'calls':0,'input':0,'output':0,'cached':0,'model':model,'reasoning_effort':effort}
        context=ai_metrics.set(metrics)
        started=time.monotonic()
        try:
            result=await provider(payload,settings)
            await costs.settle(cost_id,success=True,cost=costs.usage_cost(metrics['model'],metrics),usage=usage_fields(metrics['model'],metrics))
            await cloud.finish(request_id,True,result.model_dump(mode='json',by_alias=True),metrics)
            return result
        except BaseException as error:
            # No provider call means no cost; a call with unknown usage keeps the whole reservation.
            spent=0 if not metrics['calls'] else costs.usage_cost(metrics['model'],metrics)
            await asyncio.shield(costs.settle(cost_id,success=False,cost=spent,usage=usage_fields(metrics['model'],metrics),error=(failure_info(error) or {}).get('code')))
            record={'request_id':request_id,'stage':stage,'operation':type(payload).__name__,'model':metrics['model'],'reasoning_effort':metrics['reasoning_effort'],
                    'prompt_version':metrics.get('prompt_version',PROMPT_VERSION),'input_tokens':metrics.get('input') if metrics.get('usage_known') else None,'output_tokens':metrics.get('output') if metrics.get('usage_known') else None,'at':datetime.now(timezone.utc).isoformat(),
                    'duration_ms':round((time.monotonic()-started)*1000),**failure_info(error)}
            try: write_failure(record)
            except Exception: pass  # Diagnostics must never hide the original failure.
            if isinstance(error,HTTPException) and isinstance(error.detail,dict):
                error.detail={**error.detail,'request_id':request_id}
            try: await asyncio.shield(cloud.finish(request_id,False,{'failure':record},metrics))
            except Exception: pass  # Reservation/lease stays bounded even if accounting is unavailable.
            raise
        finally: ai_metrics.reset(context)

    @app.post('/api/v1/phrases/generate',response_model=PhraseSuggestion)
    async def generate(request: Request,payload: GenerateRequest):
        return await ai_request(request,payload,'materials',generate_suggestion)

    @app.post('/api/v1/phrases/suggest',response_model=ExpressionSuggestions)
    async def suggest(request: Request,payload: GenerateRequest):
        return await ai_request(request,payload,'suggest',suggest_expressions)

    @app.post('/api/v1/phrases/draft',response_model=ExpressionSuggestions)
    async def draft(request:Request,payload:GenerateRequest):
        return await ai_request(request,payload,'suggest',suggest_expressions,draft=True)

    @app.post('/api/v1/phrases/japanese-prompt',response_model=JapanesePromptResult)
    async def japanese_prompt(request:Request,payload:EnglishPromptRequest):
        return await ai_request(request,payload,'suggest',generate_japanese_prompt,draft=True)

    @app.post('/api/v1/phrases/english-prompt',response_model=EnglishPromptResult)
    async def english_prompt(request:Request,payload:EnglishPromptRequest):
        # English-to-English cards: the recall task itself is written in English.
        return await ai_request(request,payload,'suggest',generate_english_prompt,draft=True)

    @app.post('/api/v1/phrases/paraphrase-set',response_model=ParaphraseSetResult)
    async def paraphrase_set(request:Request,payload:ParaphraseSetRequest):
        # A plain word -> 3-5 upgrade candidates. Each chosen word is then saved as its own card.
        return await ai_request(request,payload,'suggest',generate_paraphrase_set,draft=True)

    @app.post('/api/v1/cards/ai')
    async def save_ai(request:Request,data:QueuedCardInput):
        user=await cloud.user(request)
        if not settings.ai_configured:raise failure(503,'ai_not_configured','AI生成の設定が必要です。')
        payload=data.model_dump(mode='json',exclude={'id','generation_id'},exclude_none=True)
        return await cloud.rpc('speakrecall_save_ai',{'p_card':str(data.id),'p_generation':str(data.generation_id),'p_payload':payload},user=user)

    @app.post('/api/v1/cards/{card_id}/materials/retry')
    async def retry_materials(card_id:UUID,request:Request):
        user=await cloud.user(request)
        return await cloud.rpc('speakrecall_retry_materials',{'p_card':str(card_id)},user=user)

    @app.post('/api/v1/phrases/materials',response_model=ConfirmedMaterials)
    async def materials(request: Request,payload: MaterialsRequest):
        return await ai_request(request,payload,'materials',generate_materials)

    @app.post('/api/v1/phrases/classify',response_model=ClassificationProposal)
    async def classify(request: Request,payload: ClassifyRequest):
        return await ai_request(request,payload,'materials',classify_expression)

    @app.get('/api/v1/learning/stats')
    async def learning_stats(request: Request):
        user=await cloud.user(request)
        return await saved_learning_stats(cloud,user)

    @app.get('/api/v1/usage')
    async def usage(request: Request):
        user=await cloud.user(request)
        return await cloud.rpc('speakrecall_usage',{'p_user':user.id})

    @app.get('/api/v1/cards')
    async def cards(request: Request,offset: int=0):
        user=await cloud.user(request)
        if offset<0: raise failure(422,'invalid_offset','取得位置が不正です。')
        return await card_page(user,offset)

    async def card_page(user,offset):
        base=f'cards?select=*,review_history(count)'
        history=(',attempt_totals:practice_attempts(count),recent_attempts:practice_attempts(event_id,self_rating,practiced_at),recent_reviews:review_history(event_id,rating,practiced_at)'
                 '&recent_attempts.order=practiced_at.desc,event_id.asc&recent_attempts.limit=20'
                 '&recent_reviews.order=practiced_at.desc,event_id.asc&recent_reviews.limit=20')
        page=f'&order=created_at.desc,id.asc&limit=500&offset={offset}'
        try:
            return await cloud.rest('GET',base+history+page,user=user)
        except HTTPException as error:
            if not isinstance(error.detail,dict) or error.detail.get('code')!='database_error':raise
            # Optional history must never block basic review. Same JWT/RLS on fallback.
            return await cloud.rest('GET',base+page,user=user)

    @app.get('/api/v1/bootstrap')
    async def bootstrap(request: Request):
        user=await cloud.user(request,allow_deletion=True)
        status=await cloud.access(user)
        if not status['allowed']:return {'access':status,'cards':[],'usage':None}
        async def all_cards():
            result=[]
            while True:
                page=await card_page(user,len(result))
                result.extend(page)
                if len(page)<500:return result
        async def optional_usage():
            try:return await cloud.rpc('speakrecall_usage',{'p_user':user.id})
            except HTTPException:return None
        cards,usage=await asyncio.gather(all_cards(),optional_usage())
        return {'access':status,'cards':cards,'usage':usage}

    @app.post('/api/v1/cards')
    async def create_card(request: Request,data: CardInput):
        user=await cloud.user(request)
        try: body=cloud.card_body(data)
        except ValidationError: raise failure(422,'invalid_materials','教材の形式を確認できませんでした。') from None
        body['user_id']=user.id
        # Migration is repeatable without duplicates. The local copy is never removed.
        if data.legacy_id:
            from urllib.parse import quote
            existing=await cloud.rest('GET','cards?select=*&legacy_id=eq.'+quote(data.legacy_id,safe=''),user=user)
            if existing: return existing[0]
        result=await cloud.rest('POST','cards',user=user,body=body,prefer='return=representation')
        return result[0]

    @app.patch('/api/v1/cards/{card_id}')
    async def edit_card(card_id: UUID,request: Request,data: CardInput):
        user=await cloud.user(request)
        try: body=cloud.card_body(data)
        except ValidationError: raise failure(422,'invalid_materials','教材の形式を確認できませんでした。') from None
        result=await cloud.rest('PATCH',f'cards?id=eq.{card_id}',user=user,body=body,prefer='return=representation')
        if not result: raise failure(404,'card_not_found','カードが見つかりません。')
        return result[0]

    @app.delete('/api/v1/cards/{card_id}')
    async def delete_card(card_id: UUID,request: Request):
        user=await cloud.user(request)
        result=await cloud.rest('DELETE',f'cards?id=eq.{card_id}',user=user,prefer='return=representation')
        if not result: raise failure(404,'card_not_found','カードが見つかりません。')
        return {'deleted':str(card_id)}

    @app.post('/api/v1/cards/{card_id}/reviews')
    async def review(card_id: UUID,request: Request,data: ReviewInput):
        user=await cloud.user(request)
        return await cloud.rpc('speakrecall_review',{'p_card':str(card_id),'p_event':str(data.event_id),'p_rating':data.rating,'p_exercise':data.exercise_id},user=user)

    @app.get('/api/v1/cards/{card_id}/attempts')
    async def attempts(card_id: UUID,request: Request,offset: int=0):
        user=await cloud.user(request)
        if offset<0: raise failure(422,'invalid_offset','取得位置が不正です。')
        return await cloud.rest('GET',f'practice_attempts?card_id=eq.{card_id}&select=*&order=practiced_at.desc,id.desc&limit=50&offset={offset}',user=user)

    @app.post('/api/v1/cards/{card_id}/attempts')
    async def save_attempts(card_id: UUID,request: Request,data: AttemptsInput):
        user=await cloud.user(request)
        tagged=data.history_version==2 or any(item.question_id is not None or item.category is not None or item.grammar is not None for item in data.attempts)
        await cloud.rpc('speakrecall_attempts_v3' if data.history_version==3 else 'speakrecall_attempts_v2' if tagged else 'speakrecall_attempts',{'p_card':str(card_id),'p_attempts':[item.record() for item in data.attempts],'p_complete':data.complete,'p_schedule':data.schedule},user=user)
        return {'saved':len(data.attempts)}

    return app


app=create_app()

