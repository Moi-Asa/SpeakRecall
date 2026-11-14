"""Bounded conversation-end capture; selection happens in the connected ChatGPT.

Only selected phrases and brief evidence reach SpeakRecall, never a transcript.
This is not a background listener or a separate AI generation call.
"""
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, model_validator

from app.mcp_phrase import Phrase

CAPTURE_INSTRUCTIONS = (
    'When SpeakRecall is selected and the user starts English practice (even just Hello), FIRST call get_capture_preferences. '
    'If enabled=true, begin as an English conversation partner and briefly say useful phrases will be saved when they finish. '
    'Do NOT require a fresh automatic-saving request in every chat. Use authorization=saved_preference at the end. '
    'If enabled=false or the setting cannot be verified, do not assume automatic saving is enabled. '
    'The user can still explicitly request saving in this chat; use authorization=explicit_request in that case. '
    'Do not enable or change settings yourself, infer consent from memory, or auto-capture unrelated ordinary chats. '
    'A cancellation or do-not-save request in this chat overrides the saved preference for this chat. '
    'Keep explicit individual save requests working with save_phrases. '
    'If enabled in settings or explicitly requested in this chat, continue normal conversation and wait until the user explicitly '
    'ends the conversation (for example: that is all for today / 今日はここまで). Then select zero to THREE useful phrases '
    'and call save_conversation_phrases once, without asking the user to select again; respect any host approval prompts. '
    'Before using saved_preference, call get_capture_preferences again: if it is now disabled, do not auto-save. '
    'Never save automatically during the conversation, on silence/disconnection, or just because the topic changed. '
    'If the user cancels automatic saving, do not capture on ending. '
    'Prioritize expressions the user asked how to say (requested_expression), actual grammar/usage corrections '
    '(actual_correction), or useful concise natural alternatives to the USER\'S OWN words (natural_alternative). '
    'Do not label natural English wrong, select arbitrary difficult assistant vocabulary, or infer difficulty without evidence. '
    'Skip cosmetic punctuation, contractions, and synonyms without a substantive reusable learning point. '
    'Skip expressions already explicitly saved in this chat. Do not force three candidates. '
    'For each selected phrase, include a short verbatim user_expression from THIS conversation and a concise Japanese '
    'learning_point. Evidence must actually support the reason; do not invent user words. Keep private names/details out '
    'of saved examples when unnecessary. Never transmit the full conversation or audio. '
    'Prefer reusable short expressions; preserve intended meaning, tense and negation. Add an accurate Japanese meaning. '
    'No candidates is valid: send items=[] and report nothing suitable to save, rather than inventing a lesson. '
    'Do not split a larger candidate list across calls or repeatedly capture at the same ending. '
    'Report the returned saved/duplicate counts briefly. Never claim success before the tool completes. '
    'If saving fails, say so and retry only the SAME selected phrases if requested. '
)


def normalized(value: str) -> str:
    return re.sub(r'\s+', ' ', value.strip()).casefold()


class CapturedPhrase(Phrase):
    reason: Literal['requested_expression', 'actual_correction', 'natural_alternative']
    user_expression: str = Field(min_length=1, max_length=300, description='Short verbatim user expression or how-to-say question from this chat. Not a transcript.')
    learning_point: str = Field(min_length=1, max_length=160, description='Concise Japanese learning point. Do not call natural English incorrect.')

    @model_validator(mode='after')
    def meaningful_change(self):
        if self.reason != 'requested_expression' and normalized(self.user_expression) == normalized(self.english):
            raise ValueError('A correction or alternative must differ from the user expression')
        return self


class ConversationCapture(BaseModel):
    model_config = ConfigDict(extra='forbid')
    items: list[CapturedPhrase] = Field(min_length=0, max_length=3)
    authorization: Literal['explicit_request', 'saved_preference'] = Field(default='explicit_request', description='Use saved_preference only after checking the enabled setting. Explicit requests remain possible even with automatic saving OFF.')

    @model_validator(mode='after')
    def unique_phrases(self):
        keys = [(normalized(p.english), normalized(p.japanese)) for p in self.items]
        if len(keys) != len(set(keys)):
            raise ValueError('Select distinct phrases')
        return self


def capture_tool():
    return {'name': 'save_conversation_phrases', 'title': '会話の最後に学習フレーズを保存',
            'description': 'At the END of English practice, save 0–3 useful phrases if get_capture_preferences reports enabled=true (authorization=saved_preference), or the user explicitly requested saving in this chat (authorization=explicit_request). An enabled preference does not need to be requested again. Current-chat cancellation overrides settings. Not during conversation. No transcript, invented mistakes or unrelated assistant vocabulary. Respect host confirmation.',
            'inputSchema': ConversationCapture.model_json_schema(),
            'annotations': {'readOnlyHint': False, 'destructiveHint': False, 'idempotentHint': True, 'openWorldHint': False},
            'securitySchemes': [{'type': 'oauth2', 'scopes': ['phrases:write']}]}


class CapturePreferenceInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    enabled: StrictBool


class NoArguments(BaseModel):
    model_config = ConfigDict(extra='forbid')


def preference_tool():
    return {'name': 'get_capture_preferences', 'title': '英会話と自動登録の設定を確認',
            'description': 'Use FIRST when SpeakRecall is selected and the user starts English conversation, including a simple Hello. Read only this user\'s saved automatic-capture setting (no phrase/history access). If enabled, start English practice without asking for repeated opt-in; capture up to three phrases only when the user ends. Check again before automatic capture. Does not change settings.',
            'inputSchema': NoArguments.model_json_schema(),
            'annotations': {'readOnlyHint': True, 'destructiveHint': False, 'idempotentHint': True, 'openWorldHint': False},
            'securitySchemes': [{'type': 'oauth2', 'scopes': ['phrases:write']}]}
