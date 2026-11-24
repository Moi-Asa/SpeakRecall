"""Bounded conversation-end capture; selection happens in the connected assistant (ChatGPT or Claude).

Only selected phrases and brief evidence reach SpeakRecall, never a transcript.
This is not a background listener. Selected phrases can queue the existing material worker.
"""
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, model_validator

from app.mcp_phrase import Phrase

END_PRACTICE_PHRASE = "That's all for today."

ENDING_GUIDANCE = (
    f'The recommended user-facing ending phrase is: {END_PRACTICE_PHRASE} '
    'When introducing automatic capture, tell the user to say this phrase at the end, '
    'then keep the conversation open until the actual save result is reported. '
    'Do not treat the phrase as an ending when it is only quoted, translated or practiced. '
    'At a clear end of English practice, finish saving BEFORE your farewell. '
    'Examples: 今日はここまで / 今日はこれで終わり / 終わりにしよう / また今度練習しよう / '
    "That's all for today / Let's stop here / I have to go now / Thanks for the practice, bye. "
    'A bare thank you/ありがとう, pause, topic change, or quoted/practiced goodbye is NOT an end request. '
    'If the user is clearly ending practice but you missed the opening setting check, '
    'call get_capture_preferences NOW instead of asking them to request saving again. '
    'When enabled, call save_conversation_phrases with authorization=saved_preference once, '
    'using 0–3 evidence-backed candidates from this chat, then report saved/duplicate counts. '
    'No suitable candidates: call with items=[] and say no new learning phrases were selected. '
    'If OFF or cancelled, do not auto-save. If unavailable, expired or failed, '
    'clearly say saving was not completed; never silently end or claim success. '
    'Do not repeat a completed capture for the same ending, including after an empty or duplicate-only result. '
    'If host approval is required, say saving is awaiting on-screen approval and wait; never bypass it. '
    'Do not say saving is complete or give the final farewell while a save is pending. '
    'If the user forcibly closes the conversation or disconnects before tool completion, saving is not guaranteed. '
)

CAPTURE_INSTRUCTIONS = (
    'When SpeakRecall is selected and the user starts English practice (even just Hello), FIRST call get_capture_preferences. '
    f'If enabled=true, begin as an English conversation partner and briefly explain: say "{END_PRACTICE_PHRASE}" '
    'to finish and keep the conversation open until the save result is reported. '
    'Do NOT require a fresh automatic-saving request in every chat. Use authorization=saved_preference at the end. '
    'If enabled=false or the setting cannot be verified, do not assume automatic saving is enabled. '
    'The user can still explicitly request saving in this chat; use authorization=explicit_request in that case. '
    'Do not enable or change settings yourself, infer consent from memory, or auto-capture unrelated ordinary chats. '
    'A cancellation or do-not-save request in this chat overrides the saved preference for this chat. '
    'Keep explicit individual save requests working with save_phrases. '
    + ENDING_GUIDANCE +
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
    'New saved phrases may queue background practice materials. generation_status=pending means queued, not ready. '
    'Report monthly_quota/unavailable as phrase saved but materials not queued. Duplicate results do not imply new generation. '
    'Do not wait for background materials before ending the conversation; wait only for the phrase-save result. '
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
            'description': f'Recommended ending: "{END_PRACTICE_PHRASE}". Finish English practice by saving BEFORE your final farewell. Ask the user to stay until the result, including any host approval. Save 0–3 useful phrases if get_capture_preferences reports enabled=true (authorization=saved_preference), or explicitly requested in this chat (authorization=explicit_request). If opening check was missed, check at closing; no repeated save request needed. Bare thanks or a quoted/practiced ending phrase is not an ending. Current-chat cancellation overrides settings. Report saved/duplicate/zero/error only from actual results. Never claim completion while pending. Other clear endings still work.',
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
            'description': f'Check at the START and clear END of English practice, even if no opening check occurred. Recommended ending: "{END_PRACTICE_PHRASE}". Read only this user\'s automatic-capture setting. If enabled, explain that ending phrase and ask the user to keep the conversation open until the save result; call save_conversation_phrases before your farewell. Bare thanks or quoted/practiced ending phrase is not an ending. Recheck before auto-save. Does not read phrases/history or change settings.',
            'inputSchema': NoArguments.model_json_schema(),
            'annotations': {'readOnlyHint': True, 'destructiveHint': False, 'idempotentHint': True, 'openWorldHint': False},
            'securitySchemes': [{'type': 'oauth2', 'scopes': ['phrases:write']}]}


def preference_guidance(enabled: bool) -> str:
    # Delivered with the live setting so the closing workflow is present even
    # when a host has not retained the opening initialize instructions.
    if enabled:
        return 'Automatic end-of-practice capture is ON. ' + ENDING_GUIDANCE + 'Respect host approval prompts and any explicit per-chat cancellation.'
    return ('Automatic end-of-practice capture is OFF. Do not auto-save on goodbye. '
            'Explicit save requests still work; do not change the setting or imply that phrases were saved.')
