"""Bounded conversation-end capture; selection happens in the connected ChatGPT.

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
    'using 0–3 candidates chosen by WHAT TO SAVE, then report saved/duplicate counts. '
    'No suitable candidates even after asking once: call with items=[] and say no new learning phrases were selected. '
    'If OFF or cancelled, do not auto-save. If unavailable, expired or failed, '
    'clearly say saving was not completed; never silently end or claim success. '
    'Do not repeat a completed capture for the same ending, including after an empty or duplicate-only result. '
    'If host approval is required, say saving is awaiting on-screen approval and wait; never bypass it. '
    'Do not say saving is complete or give the final farewell while a save is pending. '
    'If the user forcibly closes the conversation or disconnects before tool completion, saving is not guaranteed. '
)

# Sent twice: in the opening instructions, and again with the live setting at the end,
# because after a long conversation the opening instructions are far away.
SELECTION_GUIDANCE = (
    'WHAT TO SAVE: what the user could NOT say naturally in this chat, never what they can already say. '
    'Reread every user turn, including the early ones, and fill up to three places strictly in this order: '
    '(1) they used Japanese for part of what they meant, left a sentence unfinished, or asked how to say it: '
    'save natural English for exactly what they meant, even if nobody asked or answered (reason=requested_expression). '
    '(2) English that was understood but clearly unnatural: save the natural version (reason=natural_alternative). '
    '(3) a grammar mistake, only if the pattern is reusable, such as a tense or a verb pattern (reason=actual_correction). '
    '(4) at most ONE upgrade, only when simple wording lost a feeling or meaning that the user explained elsewhere in this chat; '
    'never make it stronger than they said (reason=natural_alternative). '
    'A lower group never takes a place from a higher one. '
    'Never save: natural English the user already said, a slip they corrected themselves, article, spelling, punctuation or contraction changes only, '
    'your own vocabulary, or Japanese asides that are not something they wanted to say in English (such as "wait a moment"). '
    'If the English was natural, do not improve it. If unsure, leave it out. '
    'Good: "昨日は結局 I didn\'t go" -> "I ended up not going." Good: "I very like this song" -> "I really like this song." '
    'Bad: "I\'m going there tomorrow." is already natural. Bad: "It was bad." -> "It was a nightmare." is stronger than they said. '
    'If nothing qualifies, do not save yet: ask ONCE, "Was there anything you wanted to say in more detail today?" '
    'If they answer, save the natural English for that answer (reason=requested_expression). '
    'If they decline or just say goodbye, call the save tool with items=[]; that is a normal result, not a failure. '
    'Do not ask when you already have something to save. '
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
    'During practice, ask natural follow-up questions (why, how, how did you feel) that need more specific English. '
    + ENDING_GUIDANCE + SELECTION_GUIDANCE +
    'If enabled in settings or explicitly requested in this chat, continue normal conversation and wait until the user explicitly '
    'ends the conversation (for example: that is all for today / 今日はここまで). Then select zero to THREE phrases by WHAT TO SAVE '
    'and call save_conversation_phrases once, without asking the user to select again; respect any host approval prompts. '
    'Before using saved_preference, call get_capture_preferences again: if it is now disabled, do not auto-save. '
    'Never save automatically during the conversation, on silence/disconnection, or just because the topic changed. '
    'If the user cancels automatic saving, do not capture on ending. '
    'Skip expressions already explicitly saved in this chat. Do not force three candidates. '
    'For each selected phrase, include a short user_expression copied character for character from ONE user turn in THIS conversation and a concise Japanese '
    'learning_point. Evidence must actually support the reason; do not invent user words. Keep private names/details out '
    'of saved examples when unnecessary. Never transmit the full conversation or audio. '
    'Prefer reusable short expressions; preserve intended meaning, tense and negation. Add an accurate Japanese meaning. '
    'Never invent a lesson to avoid an empty result. '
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
        return 'Automatic end-of-practice capture is ON. ' + ENDING_GUIDANCE + SELECTION_GUIDANCE + 'Respect host approval prompts and any explicit per-chat cancellation.'
    return ('Automatic end-of-practice capture is OFF. Do not auto-save on goodbye. '
            'Explicit save requests still work; do not change the setting or imply that phrases were saved.')
