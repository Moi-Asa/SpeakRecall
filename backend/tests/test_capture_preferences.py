from uuid import uuid4

import pytest

from app.cloud import SupabaseGateway
from tests.test_mcp import client, headers, gateway, OWNER
from tests.test_conversation_capture import phrase


@pytest.fixture
def preferences(gateway, monkeypatch):
    calls=[]
    original=SupabaseGateway.rpc
    async def rpc(self,name,body,user=None):
        calls.append((name,body))
        if name.endswith('_capture_preferences'):
            assert body['p_user']==OWNER
            return {'enabled':body.get('p_enabled',False),'mode':'conversation_end','max_phrases':3}
        if name.endswith('_save_conversation_authorized'):
            return {'status':'capture_disabled','saved':0,'items':[]}
        return await original(self,name,body,user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    return calls


def test_first_party_preference_changes_require_supabase_auth_and_derive_owner(preferences):
    c=client();path='/api/v1/mcp/capture-preferences'
    assert c.put(path,headers=headers(),json={'enabled':True}).status_code==401
    own={'Authorization':'Bearer own-supabase-session'}
    assert c.get(path,headers=own).json()['enabled'] is False
    result=c.put(path,headers=own,json={'enabled':True})
    assert result.status_code==200 and result.json()['enabled'] is True
    assert ('speakrecall_mcp_set_capture_preferences',{'p_user':OWNER,'p_enabled':True}) in preferences
    for data in ({'enabled':'true'},{'enabled':1},{'enabled':None},{'enabled':True,'user_id':str(uuid4())}):
        assert c.put(path,headers=own,json=data).status_code==422


def test_mcp_can_only_read_own_preference_not_change_it(preferences):
    c=client()
    query={'jsonrpc':'2.0','id':1,'method':'tools/call','params':{'name':'get_capture_preferences','arguments':{}}}
    result=c.post('/mcp',headers=headers(),json=query).json()['result']
    assert result['structuredContent']=={'enabled':False,'mode':'conversation_end','max_phrases':3}
    query['params']['arguments']={'user_id':str(uuid4())}
    assert c.post('/mcp',headers=headers(),json=query).json()['error']['code']==-32602
    query['params']={'name':'set_capture_preferences','arguments':{'enabled':True}}
    assert c.post('/mcp',headers=headers(),json=query).json()['error']['code']==-32602
    assert not any(name.endswith('_set_capture_preferences') for name,_ in preferences)


def test_auto_capture_propagates_authorization_and_never_reports_off_as_success(preferences):
    payload={'jsonrpc':'2.0','id':1,'method':'tools/call','params':{'name':'save_conversation_phrases',
        'arguments':{'items':[phrase()],'authorization':'saved_preference'}}}
    result=client().post('/mcp',headers=headers(),json=payload).json()['result']
    assert result['isError'] is True and result['structuredContent']['status']=='capture_disabled'
    body=next(body for name,body in preferences if name.endswith('_save_conversation_authorized'))
    assert body['p_authorization']=='saved_preference'
    assert 'p_user' not in body


@pytest.mark.parametrize('enabled',[False,True])
def test_live_preference_result_carries_matching_closing_workflow(preferences,monkeypatch,enabled):
    original=SupabaseGateway.rpc
    async def rpc(self,name,body,user=None):
        if name.endswith('_capture_preferences'):
            return {'enabled':enabled,'mode':'conversation_end','max_phrases':3}
        return await original(self,name,body,user)
    monkeypatch.setattr(SupabaseGateway,'rpc',rpc)
    result=client().post('/mcp',headers=headers(),json={'jsonrpc':'2.0','id':1,'method':'tools/call',
        'params':{'name':'get_capture_preferences','arguments':{}}}).json()['result']
    assert result['structuredContent']=={'enabled':enabled,'mode':'conversation_end','max_phrases':3}
    guidance=result['content'][1]['text']
    if enabled:
        assert 'before your farewell' in guidance.lower()
        assert 'missed the opening setting check' in guidance
        assert 'items=[]' in guidance
        assert 'cancelled' in guidance and 'bare thank you' in guidance.lower()
        assert 'never silently end or claim success' in guidance
    else:
        assert 'OFF' in guidance and 'Do not auto-save' in guidance
    assert not any(name.endswith('_save_conversation_authorized') for name,_ in preferences)
