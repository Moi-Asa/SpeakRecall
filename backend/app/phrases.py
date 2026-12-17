from app.target_matching import matches_target
from app.prompts import PARAPHRASE_SET_CARD,PARAPHRASE_SET_CARD_VERSION,prompt_for
from uuid import uuid4
from pydantic.json_schema import SkipJsonSchema
from app.grammar import GrammarLabel
from app.japanese_prompt import EnglishPromptRequest,EnglishPromptResult,JapanesePromptResult,ParaphraseSetRequest,ParaphraseSetResult,contains_stem,reveals_answer
from app.suggestions import QuickSuggestions
from app.insights import ExpressionInsight,SavedExpressionInsight,optional_insight
import asyncio
from contextvars import ContextVar

ai_metrics: ContextVar[dict | None] = ContextVar('ai_metrics', default=None)
import json
import re
import unicodedata
import time
from collections import deque
from threading import Lock
from typing import Literal, Annotated

from openai import AsyncOpenAI, APITimeoutError, RateLimitError, AuthenticationError, OpenAIError, APIConnectionError, InternalServerError, PermissionDeniedError
from app.ai_cost import ai_api_key
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator, field_validator
from pydantic_core import PydanticCustomError

from app.config import Settings
from app.diagnostics import validation_issues,write_generation


JAPANESE_TEXT = re.compile('[\u3040-\u30ff\u3400-\u9fff]')

def normalize_exercise_text(value: str) -> str:
    return re.sub(r"[\s.!?。！？、,]+", "", unicodedata.normalize("NFKC", value).casefold())

def normalize_form(value: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+(?:'[a-z]+)?", unicodedata.normalize("NFKC", value).casefold().replace("’", "'")))


def contains_target(answer: str, forms: list[str]) -> bool:
    text = f" {normalize_form(answer)} "
    return any(f" {form} " in text for form in forms)

class GenerateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    japanese: str = Field(min_length=1, max_length=1000)
    context: str = Field(default="", max_length=2000)
    # en: an English-to-English card. "japanese" then holds the English recall task.
    # paraphrase: an English card whose tasks give a sentence to say another way with the target.
    prompt_language: Literal['ja','en','paraphrase'] = Field(default='ja',exclude_if=lambda value:value=='ja')
    # CEFR level of paraphrase tasks. Only for prompt_language=paraphrase.
    paraphrase_level: Literal['b1','b2','c1'] | None = Field(default=None,exclude_if=lambda value:value is None)
    # Cards chosen from a paraphrase set: the plain word they upgrade and the other words of the set.
    paraphrase_base: str | None = Field(default=None,max_length=40,exclude_if=lambda value:value is None)
    paraphrase_siblings: list[str] | None = Field(default=None,max_length=5,exclude_if=lambda value:value is None)


class LearningChoice(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra='forbid')
    practiceType: Literal['reaction','pattern','vocabulary']
    targetExpression: str = Field(min_length=1,max_length=500)
    replaceablePart: str = Field(max_length=500)

    @model_validator(mode='after')
    def check_slot(self):
        if self.practiceType=='pattern' and not self.replaceablePart:
            raise ValueError('Pattern needs a replaceable part')
        if self.practiceType=='reaction' and self.replaceablePart:
            raise ValueError('Fixed response cannot have a replaceable part')
        return self


class ClassificationProposal(LearningChoice):
    explanation: str = Field(min_length=1,max_length=500)
    example: str = Field(min_length=1,max_length=500)


class ClassifyRequest(GenerateRequest):
    english: str = Field(min_length=1,max_length=2000)


class MaterialsRequest(GenerateRequest):
    english: str = Field(min_length=1, max_length=2000)
    learning_choice: LearningChoice | None = None


class ExpressionOption(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    english: str = Field(min_length=1, max_length=2000)
    explanation: str = Field(min_length=1, max_length=1000)
    insight: ExpressionInsight | None = Field(default=None,exclude_if=lambda value:value is None)

    @field_validator('insight',mode='before')
    @classmethod
    def optional_explanation(cls,value):
        return optional_insight(value)


class ExpressionSuggestions(BaseModel):
    model_config = ConfigDict(extra="forbid")
    main: ExpressionOption
    alternatives: list[ExpressionOption] = Field(max_length=3)

    @model_validator(mode="after")
    def unique_expressions(self):
        values = [normalize_exercise_text(item.english) for item in [self.main, *self.alternatives]]
        if len(values) != len(set(values)):
            raise ValueError("Duplicate expressions")
        return self

class SentencePractice(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    prompt: str = Field(min_length=1, max_length=2000)
    reference: str = Field(min_length=1, max_length=2000)


class QuestionMetadata(BaseModel):
    practiceMethods: list[Literal['transformation','expansion','context']] = Field(default_factory=list,max_length=3)
    question_id: str | None = Field(default=None,min_length=1,max_length=100,pattern=r'^[A-Za-z0-9_-]+$')
    grammar: GrammarLabel | None = None


class ConversationPractice(SentencePractice,QuestionMetadata):
    category: Literal['conversation'] | None = None
    context: str = Field(min_length=1, max_length=2000)
    partner: str = Field(min_length=1, max_length=2000)


class VariationPractice(SentencePractice,QuestionMetadata):
    category: Literal['application'] | None = None
    structure: str = Field(min_length=1, max_length=500)

class LearningConstraintError(ValueError):
    pass


class ClassificationEvidence(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra='forbid')
    reason: str = Field(min_length=1, max_length=500)
    learning_focus: Literal['fixed_response', 'productive_structure', 'lexical_item']
    replaceable_part: str = Field(max_length=500)


class PhraseSuggestion(BaseModel):
    exerciseVersion: Literal[2] | None = Field(default=None,exclude_if=lambda value:value is None)
    practice_type: Literal['pattern', 'reaction', 'fixed_phrase', 'vocabulary'] = 'pattern'
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    expressionInsight: SavedExpressionInsight | None = Field(default=None,exclude_if=lambda value:value is None)
    # Set by the server for English-to-English cards; never requested from the model.
    promptLanguage: SkipJsonSchema[Literal['ja','en','paraphrase']] = Field(default='ja',exclude_if=lambda value:value=='ja')
    paraphraseLevel: SkipJsonSchema[Literal['b1','b2','c1'] | None] = Field(default=None,exclude_if=lambda value:value is None)
    paraphraseBase: SkipJsonSchema[str | None] = Field(default=None,exclude_if=lambda value:value is None)
    @field_validator('expressionInsight',mode='before')
    @classmethod
    def optional_saved_explanation(cls,value):
        return optional_insight(value,saved=True)

    english: str = Field(min_length=1, max_length=2000)
    explanation: str = Field(min_length=1, max_length=2000)
    target_structure: str = Field(min_length=1, max_length=500)
    target_forms: list[Annotated[str, Field(min_length=1, max_length=500)]] = Field(default_factory=list, max_length=8)
    sentence_practice: SentencePractice
    conversation_practice: ConversationPractice
    variations: list[VariationPractice] = Field(min_length=3, max_length=5)
    conversations: list[ConversationPractice] | None = Field(default=None, min_length=2, max_length=2)
    # Generation-only evidence. Existing persisted materials remain readable.
    classification: ClassificationEvidence | None = Field(default=None, exclude=True)

    @model_validator(mode="after")
    def check_variations(self):
        if self.expressionInsight and self.expressionInsight.english!=self.english:self.expressionInsight=None
        def normalize(value: str) -> str:
            return normalize_exercise_text(value)
        if len(self.variations) not in (3, 4, 5):
            raise ValueError('Expected three, four or five variations')
        if len(self.variations) in (4, 5) and self.conversations is None:
            raise ValueError('Four/five variations require two conversations')
        if self.conversations is not None:
            if self.conversation_practice != self.conversations[0]:
                fields=('context','partner','prompt','reference')
                if self.exerciseVersion==2 and all(getattr(self.conversation_practice,k)==getattr(self.conversations[0],k) for k in fields):self.conversation_practice=self.conversations[0].model_copy(deep=True)
                else:raise ValueError('Conversation compatibility alias must match first pair')
            if len({normalize(item.prompt) for item in self.conversations}) != 2 or len({normalize(item.context) for item in self.conversations}) != 2:
                raise ValueError('Conversation situations must be distinct')
            if any(normalize(item.partner) == normalize(item.reference) for item in self.conversations):
                raise ValueError('Partner utterance cannot be copied as the learner reply')
        questions=[*self.variations,*(self.conversations or [self.conversation_practice])]
        if self.exerciseVersion==2 and isinstance(self,(GeneratedSuggestion,GeneratedMaterials)):
            for item in questions:
                if item.question_id is None:item.question_id=str(uuid4())
        ids=[item.question_id for item in questions if item.question_id is not None]
        if len(ids)!=len(set(ids)):raise ValueError('Duplicate question IDs')
        for item in questions:
            if not isinstance(self,(GeneratedSuggestion,GeneratedMaterials)) and item.question_id is None and (item.category is not None or item.grammar is not None):raise ValueError('Tagged question requires an ID')
            if item.question_id is not None and item.category is None:raise ValueError('Question ID requires category')
            if self.exerciseVersion!=2 and item.category=='application' and item.question_id is not None and item.grammar is None:raise ValueError('Application question requires grammar')
        references = [normalize(item.reference) for item in self.variations]
        prompts = [normalize(item.prompt) for item in self.variations]
        def duplicate_paths(values,field):
            return [f'variations.{i}.{field}' for i,value in enumerate(values) if values.count(value)>1]
        if len(set(prompts)) != len(prompts):
            raise PydanticCustomError('duplicate_prompts','Variation prompts must be distinct',{'paths':duplicate_paths(prompts,'prompt')})
        if self.exerciseVersion==2:
            for item in questions:
                # A verbatim original followed by more speech is visibly an expansion.
                original=normalize_form(self.english);answer=normalize_form(item.reference)
                if answer.startswith(original+' ') and 'expansion' not in item.practiceMethods:item.practiceMethods.append('expansion')
                if not item.practiceMethods or len(item.practiceMethods)!=len(set(item.practiceMethods)):raise ValueError('Invalid practiceMethods')
            if len(set(references)) != len(references):raise PydanticCustomError('duplicate_references','Application references must be distinct',{'paths':duplicate_paths(references,'reference')})
            if not self.target_forms:raise ValueError('Target forms required')
            if self.sentence_practice.reference!=self.english:raise ValueError('Original reference changed')
            if self.conversations:self.conversation_practice=self.conversations[0].model_copy(deep=True)
            if any(contains_target(item.prompt,self.target_forms) for item in questions) or any(contains_target(item.context,self.target_forms) or contains_target(item.partner,self.target_forms) for item in (self.conversations or [])):raise ValueError('Answer leakage')
        elif self.practice_type in ('pattern','vocabulary'):
            if len(set(references)) != len(references):
                raise PydanticCustomError('duplicate_references','Variation references must be distinct',{'paths':duplicate_paths(references,'reference')})
            if normalize(self.english) in references:
                raise PydanticCustomError('original_reused','Variations must be distinct from the original',{'paths':[f'variations.{i}.reference' for i,value in enumerate(references) if value==normalize(self.english)]})
        if any(normalize(item.structure) != normalize(self.target_structure) for item in self.variations):
            raise ValueError("Variations must identify the same target structure")
        if normalize(self.conversation_practice.partner) == normalize(self.conversation_practice.reference):
            raise ValueError("Partner utterance cannot be copied as the learner reply")
        answers = [self.sentence_practice.reference, *(item.reference for item in self.variations), self.conversation_practice.reference, *(item.reference for item in self.conversations or [])]
        if self.exerciseVersion!=2 and self.practice_type in ("reaction", "fixed_phrase"):
            if any(normalize(answer) != normalize(self.english) for answer in answers):
                raise ValueError("All learner answers must retain the chosen expression")
        elif self.target_forms:
            forms = [normalize_form(form) for form in self.target_forms]
            if any(len(form) < 3 or form in {"the", "you", "and", "are", "was", "can"} for form in forms):
                raise ValueError("Target forms must identify a meaningful expression")
            paired=[('english',self.english),('sentence_practice.reference',self.sentence_practice.reference),*[(f'variations.{i}.reference',q.reference) for i,q in enumerate(self.variations)],*[(f'conversations.{i}.reference',q.reference) for i,q in enumerate(self.conversations or [self.conversation_practice])]]
            bad=[path for path,answer in paired if not matches_target(answer,forms,self.exerciseVersion==2)]
            question_ids={**{f'variations.{i}.reference':q.question_id for i,q in enumerate(self.variations)},**{f'conversations.{i}.reference':q.question_id for i,q in enumerate(self.conversations or [self.conversation_practice])}}
            if bad:raise PydanticCustomError('target_mismatch','A learner answer is missing the target expression',{'paths':bad,'question_ids':question_ids})
        return self

class ConfirmedMaterials(PhraseSuggestion):
    # Canonical response for the new two-stage API. Old /generate remains compatible.
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid", populate_by_name=True)
    practice_type: Literal['reaction', 'pattern', 'vocabulary'] = Field(alias="practiceType")
    target_structure: str = Field(min_length=1, max_length=500, alias="targetExpression")


class GeneratedConversation(ConversationPractice):
    question_id: SkipJsonSchema[str | None] = None
    category: Literal['conversation']
    grammar: GrammarLabel | None
    context: str = Field(min_length=1, max_length=80)
    prompt: str = Field(min_length=1, max_length=100)
    partner: str = Field(min_length=1, max_length=200)


class GeneratedSentence(SentencePractice):
    prompt: str = Field(min_length=1, max_length=100)


class GeneratedVariation(VariationPractice):
    question_id: SkipJsonSchema[str | None] = None
    category: Literal['application']
    grammar: GrammarLabel | None
    prompt: str = Field(min_length=1, max_length=100)


class GeneratedSuggestion(PhraseSuggestion):
    expressionInsight: SkipJsonSchema[SavedExpressionInsight | None] = Field(default=None,exclude_if=lambda value:value is None)
    classification: SkipJsonSchema[ClassificationEvidence | None] = Field(default=None,exclude=True)
    conversation_practice: GeneratedConversation
    sentence_practice: GeneratedSentence
    variations: list[GeneratedVariation] = Field(min_length=5, max_length=5)
    conversations: list[GeneratedConversation] = Field(min_length=2, max_length=2)


class GeneratedMaterials(ConfirmedMaterials):
    expressionInsight: SkipJsonSchema[SavedExpressionInsight | None] = Field(default=None,exclude_if=lambda value:value is None)
    classification: SkipJsonSchema[ClassificationEvidence | None] = Field(default=None,exclude=True)
    conversation_practice: GeneratedConversation
    sentence_practice: GeneratedSentence
    variations: list[GeneratedVariation] = Field(min_length=5, max_length=5)
    conversations: list[GeneratedConversation] = Field(min_length=2, max_length=2)


# Strict current generation contract; legacy generated snapshots remain parseable above.
class CurrentGeneratedSuggestion(GeneratedSuggestion):
    variations: list[GeneratedVariation] = Field(min_length=5,max_length=5)

class CurrentGeneratedMaterials(GeneratedMaterials):
    variations: list[GeneratedVariation] = Field(min_length=5,max_length=5)


class CompactQuestion(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True,extra='forbid')
    prompt: str = Field(min_length=1,max_length=100)
    reference: str = Field(min_length=1,max_length=2000)
    practiceMethods: list[Literal['transformation','expansion','context']] = Field(min_length=1,max_length=3)
    grammar: GrammarLabel | None


class CompactConversation(CompactQuestion):
    context: str = Field(min_length=1,max_length=80)
    partner: str = Field(min_length=1,max_length=200)


class CompactGeneratedMaterials(BaseModel):
    """Provider-only contract. Deterministic duplicates are restored before validation."""
    model_config = ConfigDict(str_strip_whitespace=True,extra='forbid')
    practiceType: Literal['pattern','reaction','vocabulary']
    targetExpression: str = Field(min_length=1,max_length=500)
    target_forms: list[Annotated[str,Field(min_length=1,max_length=500)]] = Field(min_length=1,max_length=8)
    explanation: str = Field(min_length=1,max_length=2000)
    sentence_prompt: str = Field(min_length=1,max_length=100)
    variations: list[CompactQuestion] = Field(min_length=5,max_length=5)
    conversations: list[CompactConversation] = Field(min_length=2,max_length=2)

    insight: ExpressionInsight | None = None

    @field_validator('insight',mode='before')
    @classmethod
    def optional_insight_value(cls,value):
        return optional_insight(value)

    def expand(self,payload: MaterialsRequest) -> CurrentGeneratedMaterials:
        conversations=[{**item.model_dump(),'category':'conversation'} for item in self.conversations]
        return CurrentGeneratedMaterials.model_validate({
            **({'expressionInsight':{**self.insight.model_dump(),'english':payload.english}} if self.insight else {}),
            'exerciseVersion':2,'english':payload.english,'practiceType':self.practiceType,
            'targetExpression':self.targetExpression,'target_forms':self.target_forms,'explanation':self.explanation,
            'sentence_practice':{'prompt':self.sentence_prompt,'reference':payload.english},
            'variations':[{**item.model_dump(),'category':'application','structure':self.targetExpression} for item in self.variations],
            'conversations':conversations,'conversation_practice':conversations[0],
        })

def material_failure_reason(error: LearningConstraintError | ValidationError) -> str:
    # Only return a fixed code. Never expose provider output, inputs or raw errors.
    if isinstance(error, ValidationError):
        errors = error.errors(include_input=False, include_url=False)
        for item in errors:
            if item['type'] in ('duplicate_prompts','duplicate_references','original_reused','target_mismatch'):
                return item['type']
            location = item['loc']
            if item['type'] == 'string_too_long':
                return 'scene_too_long' if 'context' in location else 'prompt_too_long'
            if 'classification' in location:
                return 'classification_mismatch'
        message = ' '.join(item['msg'] for item in errors)
    else:
        message = str(error)
    if any(term in message for term in ('Classification', 'Pattern needs', 'Fixed response', 'must be a pattern', 'must be reaction')):
        return 'classification_mismatch'
    if 'too long' in message:
        return 'scene_too_long'
    if any(term in message for term in ('target expression', 'Target forms', 'target forms')):
        return 'target_mismatch'
    if 'All learner answers' in message:
        return 'reaction_mismatch'
    if 'distinct' in message:
        return 'duplicate_exercises'
    return 'invalid_structure'


def validate_classification(material: PhraseSuggestion, enforce_defaults: bool = True):
    evidence = material.classification
    expected = {'reaction':'fixed_response', 'fixed_phrase':'fixed_response',
                'pattern':'productive_structure', 'vocabulary':'lexical_item'}
    if evidence is None or evidence.learning_focus != expected[material.practice_type]:
        raise LearningConstraintError('Classification contradicts learning focus')
    if material.practice_type == 'pattern' and not evidence.replaceable_part:
        raise LearningConstraintError('Pattern needs a replaceable part')
    if material.practice_type in ('reaction', 'fixed_phrase') and evidence.replaceable_part:
        raise LearningConstraintError('Fixed response cannot have a replaceable part')
    # Known productive construction: block the observed reaction misclassification,
    # including negation/inflection, without guessing arbitrary English grammar.
    if enforce_defaults and contains_target(material.english, ['end up', 'ends up', 'ended up', 'ending up']) and material.practice_type != 'pattern':
        raise LearningConstraintError('end up + -ing must be a pattern')
    if enforce_defaults and normalize_exercise_text(material.english) in {'noway', 'thatmakessense'} and material.practice_type not in ('reaction', 'fixed_phrase'):
        raise LearningConstraintError('Known fixed response must be reaction')

def failure(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


class UsageLimiter:
    """Shared per-process budget. No untrusted client identifiers or proxy headers."""
    def __init__(self, limit: int, window: int = 3600):
        self.limit = limit
        self.window = window
        self.calls: deque[float] = deque()
        self.lock = Lock()

    def reserve(self, now: float | None = None) -> None:
        now = time.monotonic() if now is None else now
        with self.lock:
            while self.calls and self.calls[0] <= now - self.window:
                self.calls.popleft()
            if len(self.calls) >= self.limit:
                error = failure(429, "usage_limit", "生成回数の上限に達しました。時間をおいてお試しください。")
                error.headers = {"Retry-After": str(self.window)}
                raise error
            self.calls.append(now)


async def generate_suggestion(payload: GenerateRequest, settings: Settings) -> PhraseSuggestion:
    return await call_ai(payload, settings, PhraseSuggestion)


async def suggest_expressions(payload: GenerateRequest, settings: Settings) -> ExpressionSuggestions:
    return await call_ai(payload, settings, ExpressionSuggestions)


async def generate_materials(payload: MaterialsRequest, settings: Settings) -> ConfirmedMaterials:
    return await call_ai(payload, settings, ConfirmedMaterials)


async def classify_expression(payload: ClassifyRequest, settings: Settings) -> ClassificationProposal:
    return await call_ai(payload, settings, ClassificationProposal)


async def call_ai(payload: GenerateRequest, settings: Settings, output_type):
    # The Japanese-prompt endpoint shares the request type but always writes Japanese.
    mode='ja' if output_type is JapanesePromptResult else 'paraphrase' if output_type is ParaphraseSetResult else getattr(payload,'prompt_language',None) or 'ja'
    level=getattr(payload,'paraphrase_level',None) if mode=='paraphrase' else None
    english_only=mode in ('en','paraphrase') or output_type is EnglishPromptResult
    base_word=getattr(payload,'paraphrase_base',None) if mode=='paraphrase' else None
    operation='reverse' if output_type in (JapanesePromptResult,EnglishPromptResult) else 'suggest' if output_type is ExpressionSuggestions else 'classify' if output_type is ClassificationProposal else 'materials'
    generation_type = {PhraseSuggestion:CurrentGeneratedSuggestion, ConfirmedMaterials:CurrentGeneratedMaterials}.get(output_type, output_type)
    quick=output_type is ExpressionSuggestions and settings.quick_suggestions
    if quick:generation_type=QuickSuggestions
    compact=output_type is ConfirmedMaterials and settings.ai_compact_materials
    if compact:generation_type=CompactGeneratedMaterials
    prompt_version,instructions=prompt_for(('suggest_quick' if quick else 'compact_materials' if compact else operation)+('_paraphrase' if mode=='paraphrase' else '_en' if english_only else '')+(f'@{level}' if level else '')) if output_type is not ParaphraseSetResult else prompt_for(f'paraphrase_set@{level}')
    if base_word:prompt_version,instructions=f'{prompt_version}+{PARAPHRASE_SET_CARD_VERSION}',instructions+PARAPHRASE_SET_CARD
    model,effort=settings.ai_route(materials=output_type not in (ExpressionSuggestions,ClassificationProposal,JapanesePromptResult,EnglishPromptResult,ParaphraseSetResult))
    started=time.monotonic();status="failed"
    metrics=ai_metrics.get()
    if metrics is None:metrics={"calls":0,"input":0,"output":0}
    if metrics is not None:metrics.update(model=model,reasoning_effort=effort,prompt_version=prompt_version,usage_known=False)
    try:
        async with asyncio.timeout(settings.ai_timeout_seconds):
            async with AsyncOpenAI(
                # The plan's key chosen by CostGuard; only isolated local development falls back to the Free key.
                api_key=ai_api_key.get() or settings.openai_key('free'),
                base_url="https://api.openai.com/v1",
                timeout=settings.ai_timeout_seconds,
                max_retries=0,
            ) as client:
                if metrics is not None: metrics['calls'] += 1
                response = await client.responses.parse(
                    model=model,
                    reasoning={'effort':effort},
                    store=False,
                    max_output_tokens=3600,
                    instructions=instructions,
                    input=json.dumps(payload.model_dump(), ensure_ascii=False),
                    text_format=generation_type,
                )
                if metrics is not None and response.usage is not None:
                    metrics['usage_known']=True
                    metrics['input'] += response.usage.input_tokens
                    metrics['output'] += response.usage.output_tokens
                    details=getattr(response.usage,'input_tokens_details',None)
                    metrics['cached']=metrics.get('cached',0)+(getattr(details,'cached_tokens',0) or 0)
                if any(part.type == "refusal" for output in response.output if output.type == "message" for part in output.content):
                    raise failure(422, "generation_refused", "この内容の候補を作成できませんでした。表現を変えてお試しください。")
                if response.status != "completed" or response.output_parsed is None:
                    raise ValueError("Incomplete response")
                suggestion = generation_type.model_validate(response.output_parsed)
                if compact:suggestion=suggestion.expand(payload)
                if quick:suggestion=ExpressionSuggestions.model_validate(suggestion.model_dump())
                if output_type is JapanesePromptResult and reveals_answer(suggestion.japanese,payload.english):
                    raise ValueError('Japanese question reveals original English')
                if output_type is EnglishPromptResult and reveals_answer(suggestion.prompt,payload.english):
                    raise ValueError('English question reveals original English')
                if output_type in (ExpressionSuggestions, ClassificationProposal, JapanesePromptResult, EnglishPromptResult, ParaphraseSetResult):
                    status="succeeded"
                    return suggestion
                choice = payload.learning_choice if isinstance(payload,MaterialsRequest) else None
                if choice and (suggestion.practice_type!=choice.practiceType or suggestion.target_structure!=choice.targetExpression):
                    raise LearningConstraintError('Classification contradicts confirmed choice')
                if suggestion.exerciseVersion!=2:validate_classification(suggestion, enforce_defaults=choice is None)
                if len(suggestion.conversation_practice.context) > 80 or len(suggestion.conversation_practice.partner) > 200 or any(len(item.prompt) > 100 for item in [suggestion.sentence_practice, *suggestion.variations, suggestion.conversation_practice]):
                    raise LearningConstraintError('Practice scene or prompt is too long')
                if isinstance(payload, MaterialsRequest) and suggestion.english != payload.english:
                    raise ValueError('Confirmed English was changed')
                if any(normalize_exercise_text(item.prompt) == normalize_exercise_text(payload.japanese) for item in suggestion.variations):
                    raise ValueError("Variation prompt duplicates original Japanese")
                if suggestion.practice_type in ('pattern', 'vocabulary') and not suggestion.target_forms:
                    raise LearningConstraintError('Missing target forms')
                for question in [*suggestion.variations,*(suggestion.conversations or [])]:
                    if question.question_id is None:question.question_id=str(uuid4())
                if suggestion.conversations:suggestion.conversation_practice=suggestion.conversations[0].model_copy(deep=True)
                if english_only:
                    if any(JAPANESE_TEXT.search(item.prompt) for item in [suggestion.sentence_practice,*suggestion.variations,*(suggestion.conversations or [])]) or any(JAPANESE_TEXT.search(item.context) for item in suggestion.conversations or []):
                        raise LearningConstraintError('English-only card contains Japanese')
                    suggestion.promptLanguage='paraphrase' if mode=='paraphrase' else 'en'
                    if level:suggestion.paraphraseLevel=level
                    if mode=='paraphrase':
                        for item in [suggestion.sentence_practice,*suggestion.variations,*(suggestion.conversations or [])]:item.prompt=close_rephrase(item.prompt)
                        if suggestion.conversations:suggestion.conversation_practice=suggestion.conversations[0].model_copy(deep=True)
                    if base_word:
                        # Every task of a set card must say the plain word so the learner upgrades it.
                        if any(not contains_stem(item.prompt,base_word) for item in [*suggestion.variations,*(suggestion.conversations or [])]):
                            raise LearningConstraintError('Paraphrase set task does not use the base word')
                        suggestion.paraphraseBase=base_word
                status="succeeded"
                return suggestion
    except (LearningConstraintError, ValidationError) as error:
        reason = material_failure_reason(error)
        raise HTTPException(status_code=502, detail={'code':'invalid_materials', 'reason':reason, 'issues':validation_issues(error) if isinstance(error,ValidationError) else [], 'message':'生成した教材が学習条件を満たしていません。入力は保持されています。もう一度生成してください。'}) from None
    except (TimeoutError, APITimeoutError):
        raise failure(504, "generation_timeout", "生成に時間がかかっています。もう一度お試しください。") from None
    except RateLimitError as error:
        if error.code in ("insufficient_quota", "billing_hard_limit_reached", "budget_exceeded"):
            raise failure(429, "provider_quota", "AIの利用枠に達しました。管理者にご確認ください。") from None
        raise failure(429, "provider_busy", "AIが混み合っています。少し待ってからお試しください。") from None
    except (InternalServerError, APIConnectionError):
        raise failure(503, "provider_unavailable", "AIに接続できませんでした。しばらくしてからお試しください。") from None
    except (AuthenticationError, PermissionDeniedError):
        raise failure(503, "ai_not_configured", "AI生成の設定を確認できませんでした。管理者にご確認ください。") from None
    except (OpenAIError, ValueError, TypeError, KeyError, AttributeError, ValidationError):
        raise failure(502, "generation_failed", "英語の候補を作成できませんでした。しばらくしてからお試しください。") from None
    finally:
        try:write_generation({'operation':operation,'model':model,'reasoning_effort':effort,'prompt_version':prompt_version,'input_tokens':metrics.get('input') if metrics.get('usage_known') else None,'output_tokens':metrics.get('output') if metrics.get('usage_known') else None,'duration_ms':round((time.monotonic()-started)*1000),'status':status})
        except Exception:pass

def close_rephrase(text:str)->str:
    """A long source sometimes loses its closing quote at the 100-character limit; close it instead of failing."""
    if not text.startswith('Rephrase: "') or text.rstrip().endswith('"'):return text
    body=text.rstrip().rstrip(':;,- ')
    return (body if len(body)<100 else body[:99].rstrip())+'"'

async def generate_japanese_prompt(payload:EnglishPromptRequest,settings:Settings)->JapanesePromptResult:
    return await call_ai(payload,settings,JapanesePromptResult)

async def generate_english_prompt(payload:EnglishPromptRequest,settings:Settings)->EnglishPromptResult:
    return await call_ai(payload,settings,EnglishPromptResult)

async def generate_paraphrase_set(payload:ParaphraseSetRequest,settings:Settings)->ParaphraseSetResult:
    return await call_ai(payload,settings,ParaphraseSetResult)
