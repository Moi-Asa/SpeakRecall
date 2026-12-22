from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.cloud import SupabaseGateway
from app.conversation_capture import ConversationCapture
from tests.test_mcp import gateway, client, headers, CARD


def phrase(**changes):
    return {'english': 'I went there yesterday.', 'japanese': '昨日そこへ行った。',
            'reason': 'actual_correction', 'user_expression': 'I go there yesterday.',
            'learning_point': '昨日の出来事には過去形wentを使う。', **changes}


def test_selection_payload_accepts_zero_to_three_evidence_backed_distinct_candidates():
    assert ConversationCapture(items=[]).items == []
    data = ConversationCapture(items=[phrase(), phrase(english='I ended up not going.', japanese='結局行かなかった。',
        reason='requested_expression', user_expression='結局行かなかったって英語で？', learning_point='end up not -ingで結局しなかった結果を表す。')])
    assert len(data.items) == 2


@pytest.mark.parametrize('items',[
    [phrase()]*4, [phrase(),phrase()],
    [phrase(user_expression='I went there yesterday.')],
    [phrase(reason='natural_alternative',user_expression='  I went there yesterday.  ')],
    [phrase(reason='difficult_assistant_word')], [phrase(user_expression='')],
    [phrase(user_expression='x'*301)], [phrase(learning_point='')],
    [phrase(user_id=str(uuid4()))], [phrase(transcript='full conversation')],
])
def test_ungrounded_shape_no_change_duplicates_or_bulk_are_rejected(items):
    with pytest.raises(ValidationError): ConversationCapture(items=items)


def call(c, items):
    return c.post('/mcp', headers=headers(), json={'jsonrpc':'2.0','id':1,'method':'tools/call',
        'params':{'name':'save_conversation_phrases','arguments':{'items':items}}})


def test_capture_uses_one_transactional_rpc_without_forwarding_model_owner(gateway,monkeypatch):
    original=SupabaseGateway.rpc
    async def rpc(self,name,body,user=None):
        if name.endswith('_save_conversation_authorized'):
            assert set(body)=={'p_token_hash','p_resource','p_items','p_authorization'}
            assert body['p_items'][0]['user_expression']=='I go there yesterday.'
            assert user is None
            return {'status':'completed','saved':1,'duplicates':0,'items':[{'index':0,'status':'saved','card_id':CARD}]}
        return await original(self,name,body,user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    r=call(client(),[phrase()]).json()['result']
    assert r['isError'] is False and r['structuredContent']['saved']==1


def test_no_candidates_is_successful_zero_not_a_fabricated_card(gateway,monkeypatch):
    original=SupabaseGateway.rpc
    async def rpc(self,name,body,user=None):
        if name.endswith('_save_conversation_authorized'):
            assert body['p_items']==[]
            return {'status':'completed','saved':0,'duplicates':0,'items':[]}
        return await original(self,name,body,user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    result=call(client(),[]).json()['result']
    assert result['isError'] is False and result['structuredContent']['items']==[]


@pytest.mark.parametrize('result',[
    {'status':'completed','saved':1,'duplicates':0,'items':[]},
    {'status':'completed','saved':1,'duplicates':0,'items':[{'index':0,'status':'saved','card_id':None}]},
    {'status':'daily_limit','saved':0,'items':[]},
])
def test_incomplete_commit_or_failure_never_becomes_success(gateway,monkeypatch,result):
    original=SupabaseGateway.rpc
    async def rpc(self,name,body,user=None):
        return result if name.endswith('_save_conversation_authorized') else await original(self,name,body,user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    assert call(client(),[phrase()]).json()['result']['isError'] is True


def test_capture_schema_rejects_before_any_save(gateway):
    for items in ([phrase()]*4,[phrase(transcript='private conversation')],[phrase(user_id=str(uuid4()))]):
        assert call(client(),items).json()['error']['code']==-32602
    assert not any(name.endswith('_save_conversation_authorized') for name,_ in gateway)


def test_selection_rules_reach_chatgpt_at_the_start_and_again_at_the_end():
    from app.conversation_capture import CAPTURE_INSTRUCTIONS, SELECTION_GUIDANCE, preference_guidance
    assert CAPTURE_INSTRUCTIONS.count(SELECTION_GUIDANCE) == 1
    assert SELECTION_GUIDANCE in preference_guidance(True)
    assert 'WHAT TO SAVE' not in preference_guidance(False)


def test_a_phrase_said_in_japanese_or_added_at_the_end_is_accepted():
    ConversationCapture.model_validate({'items': [{'english': 'I ended up not going.', 'japanese': '結局行かなかった。',
        'reason': 'requested_expression', 'user_expression': '昨日は結局 I didn\'t go', 'learning_point': '結局〜した、は end up'}]})
