import hashlib
import json
from dataclasses import dataclass
from uuid import UUID, uuid4

import httpx
from fastapi import Request
from pydantic import BaseModel, ConfigDict, Field, AwareDatetime, model_validator
from typing import Literal

from app.config import Settings
from app.insights import SavedExpressionInsight
from app.grammar import GrammarLabel
from app.phrases import LearningChoice, ConfirmedMaterials, ClassifyRequest, MaterialsRequest, failure
from app.diagnostics import PROMPT_VERSION


@dataclass
class CloudUser:
    id: str
    token: str
    apple_sub: str | None = None


class CardInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    japanese: str = Field(min_length=1, max_length=1000)
    english: str = Field(min_length=1, max_length=2000)
    context: str = Field(default="", max_length=2000)
    source: str = Field(default="manual", pattern="^(manual|ai)$")
    materials: dict | None = None
    legacy_id: str | None = Field(default=None, max_length=200)


class QueuedCardInput(BaseModel):
    model_config=ConfigDict(str_strip_whitespace=True,extra='forbid')
    id: UUID
    generation_id: UUID
    japanese: str=Field(min_length=1,max_length=1000)
    english: str=Field(min_length=1,max_length=2000)
    context: str=Field(default='',max_length=2000)
    learning_choice: LearningChoice | None=None
    insight: SavedExpressionInsight | None=None
    # Only sent for English-to-English cards, so earlier Japanese saves stay identical for idempotent retries.
    prompt_language: Literal['en','paraphrase'] | None=None
    paraphrase_level: Literal['b1','b2','c1'] | None=None
    paraphrase_base: str | None=Field(default=None,max_length=40)
    paraphrase_siblings: list[str] | None=Field(default=None,max_length=5)


class ReviewInput(BaseModel):
    event_id: UUID
    rating: str = Field(pattern="^(again|hard|good)$")
    exercise_id: str = Field(min_length=1, max_length=200)


class PracticeAttemptInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    event_id: UUID
    exercise_id: str = Field(min_length=1,max_length=200)
    input_mode: Literal['flashcard']
    answer: None = None
    ai_result: None = None
    self_rating: Literal['again','hard','good','recalled','not_yet']
    is_recalled: bool | None = None
    session_id: UUID | None = None
    prompt: str = Field(max_length=2000)
    reference: str = Field(max_length=2000)
    practiced_at: AwareDatetime
    question_id: str | None = Field(default=None,min_length=1,max_length=200,pattern=r'^[A-Za-z0-9_-]+$')
    category: Literal['original','application','conversation'] | None = None
    grammar: GrammarLabel | None = None
    practiceMethods: list[Literal['transformation','expansion','context']] | None = Field(default=None,max_length=3)
    recall_context: Literal['independent','after_reference'] | None = None

    def record(self):
        # The database compares the label with the saved material, so keep its empty values.
        grammar={'grammar':self.grammar.model_dump(mode='json')} if self.grammar else {}
        return {**self.model_dump(mode='json',exclude_none=True),**grammar,'answer':None,'ai_result':None}


class AccountDeletionInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    confirm: Literal[True]
    # A fresh one-time code from Apple, only from people who signed in with Apple.
    apple_code: str | None = Field(default=None,min_length=1,max_length=2000)


class AttemptsInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    attempts: list[PracticeAttemptInput] = Field(min_length=1,max_length=7)
    history_version: Literal[1,2,3] = 1
    complete: bool = False
    schedule: bool = False

    @model_validator(mode='after')
    def consistent_binary_session(self):
        binary=any(item.self_rating in ('recalled','not_yet') or item.is_recalled is not None or item.session_id is not None for item in self.attempts)
        if binary:
            if self.history_version!=3 or len(self.attempts)>4: raise ValueError('Binary history requires version 3 and at most four questions')
            session=self.attempts[0].session_id
            if session is None: raise ValueError('Session required')
            for item in self.attempts:
                if item.session_id!=session or item.is_recalled is None or item.self_rating!=('recalled' if item.is_recalled else 'not_yet'): raise ValueError('Inconsistent binary history')
        elif self.history_version==3: raise ValueError('Binary history required')
        return self


def apple_subject(profile) -> str | None:
    identities = profile.get('identities')
    for identity in identities if isinstance(identities, list) else []:
        if isinstance(identity, dict) and identity.get('provider') == 'apple':
            data = identity.get('identity_data')
            value = data.get('sub') if isinstance(data, dict) else None
            if isinstance(value, str) and value: return value
    return None


class SupabaseGateway:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.url = settings.supabase_url.rstrip('/')

    async def user(self, request: Request, *, allow_deletion=False) -> CloudUser:
        if not self.settings.supabase_configured:
            raise failure(503, "cloud_not_configured", "Supabaseの設定が必要です。設定手順をご確認ください。")
        authorization = request.headers.get("Authorization", "")
        if not authorization.startswith("Bearer "):
            raise failure(401, "sign_in_required", "ログインしてください。")
        token = authorization[7:]
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.get(self.url + '/auth/v1/user', headers=self.headers(token))
            if response.status_code != 200:
                raise ValueError('Invalid session')
            profile = response.json()
            user=CloudUser(str(UUID(profile['id'])), token, apple_subject(profile))
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            raise failure(401, "sign_in_required", "ログインの有効期限を確認できません。ログインし直してください。") from None
        if not allow_deletion:
            status=await self.access(user)
            if not status['allowed']:
                raise failure(403,'invite_required','このアカウントでは、まだ利用できません。')
        return user

    async def access(self,user: CloudUser):
        status=await self.rpc('speakrecall_alpha_status',{'p_user':user.id})
        if not isinstance(status,dict) or not isinstance(status.get('private_enabled'),bool) or not isinstance(status.get('member'),bool):
            raise failure(503,'alpha_not_configured','利用権限を確認できませんでした。')
        if self.settings.environment=='production' and not status['private_enabled'] and not self.settings.public_signup:
            raise failure(503,'alpha_not_configured','利用の設定を確認しています。')
        return {'authenticated':True,'private_enabled':status['private_enabled'],'allowed':not status['private_enabled'] or status['member']}

    def headers(self, token: str | None = None):
        if token is not None:
            return {"apikey": self.settings.supabase_publishable_key.get_secret_value(), "Authorization": f"Bearer {token}"}
        secret = self.settings.supabase_service_role_key.get_secret_value()
        headers = {"apikey": secret}
        if secret.startswith('eyJ'):
            headers['Authorization'] = f'Bearer {secret}'
        return headers

    async def rest(self, method: str, path: str, *, user: CloudUser | None = None, body=None, prefer=None):
        headers = self.headers(user.token if user else None)
        if prefer: headers['Prefer'] = prefer
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                response = await client.request(method, self.url + '/rest/v1/' + path, headers=headers, json=body)
            if response.status_code >= 400:
                if path in ('rpc/speakrecall_attempts_v2','rpc/speakrecall_attempts_v3') and 'PGRST202' in response.text:
                    raise failure(503,'practice_update_required','学習履歴の更新が必要です。管理者に'+('ASA-65' if path.endswith('_v3') else 'ASA-57')+'のSQL適用をご確認ください。')
                for code in ('invalid_question','invalid_grammar','event_conflict'):
                    if code in response.text:
                        raise failure(409 if code=='event_conflict' else 422,code,'設問と履歴の対応を確認できませんでした。保存済みのカードから再開してください。')
                for code in ['monthly_quota','service_quota','request_rate_limit','regeneration_limit','generation_busy','job_expired','job_not_owned']:
                    if code in response.text:
                        raise failure(429 if code != 'job_not_owned' else 403, code, {
                            'monthly_quota':'今月のAIカード枠を使い切りました。Manual登録と復習は引き続き利用できます。',
                            'service_quota':'今月のAI作成の受付を終了しました。手動登録と復習は引き続き利用できます。',
                            'request_rate_limit':'操作が集中しています。少し待ってからお試しください。',
                            'regeneration_limit':'このカードの再生成上限に達しました。',
                            'generation_busy':'同じカードの生成が進行中です。',
                            'job_expired':'利用月が変わりました。新しい登録を開始してください。',
                            'job_not_owned':'この生成操作は利用できません。',
                        }[code])
                raise failure(503,'database_error','保存先に接続できません。SupabaseのSQL設定と接続を確認してください。')
            return response.json() if response.content else None
        except httpx.HTTPError:
            raise failure(503,'database_error','保存先に接続できません。しばらくしてからお試しください。') from None

    async def delete_account(self, user: CloudUser):
        # Every table that names a user is removed with the account by its foreign key.
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.delete(self.url + f'/auth/v1/admin/users/{UUID(user.id)}', headers=self.headers())
        except httpx.HTTPError:
            raise failure(503,'deletion_failed','アカウントを削除できませんでした。時間をおいてお試しください。') from None
        # Already gone is the same result for a repeated request.
        if response.status_code not in (200,204,404):
            raise failure(503,'deletion_failed','アカウントを削除できませんでした。時間をおいてお試しください。')

    async def rpc(self, name, body, user=None):
        return await self.rest('POST','rpc/'+name,user=user,body=body)

    async def begin(self, user: CloudUser, job: UUID, stage: str, payload, draft=False):
        model,effort=self.settings.ai_route(materials=stage!='suggest' and not isinstance(payload,ClassifyRequest))
        digest=hashlib.sha256(json.dumps({'operation':type(payload).__name__,'payload':payload.model_dump(),'model':model,'reasoning_effort':effort,'quick_suggestions':self.settings.quick_suggestions if stage=='suggest' else False,'compact_materials':self.settings.ai_compact_materials if isinstance(payload,MaterialsRequest) else False,'prompt_version':PROMPT_VERSION},sort_keys=True,ensure_ascii=False).encode()).hexdigest()
        request_id=str(uuid4())
        result=await self.rpc('speakrecall_begin_draft' if draft else 'speakrecall_begin_ai',{'p_user':user.id,'p_job':str(job),'p_request':request_id,**({} if draft else {'p_stage':stage}),'p_hash':digest})
        return request_id,result

    async def finish(self, request_id, success, result, metrics):
        await self.rpc('speakrecall_finish_ai',{'p_request':request_id,'p_success':success,'p_result':result,'p_calls':metrics['calls'],'p_input':metrics['input'],'p_output':metrics['output']})
        if not success and result is not None:
            # Existing RPC clears failed results. Store diagnostics in the existing
            # result column afterward; only completed requests are used as AI cache.
            await self.rest('PATCH',f'ai_requests?id=eq.{request_id}&status=eq.failed',body={'result':result})

    def card_body(self, data: CardInput):
        materials=data.materials
        if materials is not None:
            validated=ConfirmedMaterials.model_validate(materials)
            if validated.english!=data.english:
                raise failure(422,'invalid_materials','英文と練習教材が一致していません。教材を再生成してください。')
            materials=validated.model_dump(mode='json',by_alias=True)
        return {'japanese':data.japanese,'english':data.english,'context':data.context,'source':data.source,'materials':materials,'practice_type':materials['practiceType'] if materials else None,'target_expression':materials['targetExpression'] if materials else None,**({'legacy_id':data.legacy_id} if data.legacy_id else {})}
