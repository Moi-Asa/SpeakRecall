from uuid import uuid4
from urllib.parse import urlparse, parse_qs

import pytest
from fastapi.testclient import TestClient
from app.cloud import CloudUser, SupabaseGateway
from app.main import create_app
from app.mcp import CLIENT, CALLBACK, SCOPE, challenge, digest
from app.phrases import failure
from tests.test_cloud import config

BASE = 'https://speakrecall-api.onrender.com'
RESOURCE = BASE + '/mcp'
ACCESS = 'sr_mcp_' + 'a' * 43
OWNER = str(uuid4())
CARD = str(uuid4())


def client():
    return TestClient(create_app(config().model_copy(update={'mcp_enabled': True})))


def headers(token=ACCESS):
    return {'Authorization': 'Bearer ' + token, 'Accept': 'application/json, text/event-stream'}


def authorization(**changes):
    return {'response_type': 'code', 'client_id': CLIENT, 'redirect_uri': CALLBACK,
            'code_challenge': challenge('v'*43), 'code_challenge_method': 'S256',
            'scope': SCOPE, 'state': 'client-state', 'resource': RESOURCE, **changes}


@pytest.fixture
def gateway(monkeypatch):
    calls = []
    async def user(self, request):
        if request.headers.get('Authorization') != 'Bearer own-supabase-session':
            raise failure(401, 'sign_in_required', 'Login required')
        return CloudUser(OWNER, 'own-supabase-session')
    async def access(self, user):
        return {'allowed': True}
    async def rpc(self, name, body, user=None):
        assert user is None  # MCP's opaque credential is NEVER a Supabase JWT.
        calls.append((name, body))
        action = name.removeprefix('speakrecall_mcp_')
        if action == 'begin': return {'status': 'pending', 'id': body['p_id']}
        if action == 'details': return {'status': 'pending', 'client': 'chatgpt'}
        if action == 'decide': return {'status': 'approved' if body['p_approve'] else 'denied', 'state': 'client-state', 'client': 'chatgpt'}
        if action == 'exchange': return {'status': 'issued'}
        if action == 'owner': return {'user_id': OWNER}
        if action == 'save': return {'status': 'saved', 'card_id': CARD}
        return {}
    monkeypatch.setattr(SupabaseGateway, 'user', user)
    monkeypatch.setattr(SupabaseGateway, 'access', access)
    monkeypatch.setattr(SupabaseGateway, 'rpc', rpc)
    return calls


def test_mcp_default_off():
    c = TestClient(create_app(config()))
    for path in ['/mcp', '/.well-known/oauth-authorization-server']:
        assert c.get(path).status_code == 404


def test_discovery_pkce_resource_and_no_broad_scopes(gateway):
    c = client()
    resource = c.get('/.well-known/oauth-protected-resource/mcp').json()
    assert resource['resource'] == RESOURCE
    meta = c.get('/.well-known/oauth-authorization-server').json()
    assert meta['scopes_supported'] == [SCOPE]
    assert meta['code_challenge_methods_supported'] == ['S256']
    assert meta['token_endpoint_auth_methods_supported'] == ['none']
    assert 'registration_endpoint' not in meta


@pytest.mark.parametrize('change',[
    {'redirect_uri': 'https://evil.example'}, {'client_id': 'attacker'},
    {'client_id': 'speakrecall-claude', 'redirect_uri': 'https://claude.ai/api/mcp/auth_callback'},
    {'code_challenge_method': 'plain'}, {'code_challenge': 'short'},
    {'resource': 'https://evil.example/mcp'}, {'scope': 'openid email'}, {'state': ''},
])
def test_authorization_rejects_unregistered_redirect_pkce_or_resource(gateway, change):
    r = client().get('/oauth/authorize', params=authorization(**change), follow_redirects=False)
    assert r.status_code == 400 and 'location' not in r.headers
    assert gateway == []


def test_full_http_flow_binds_owner_and_only_passes_hashes_to_db(gateway):
    c = client()
    r = c.get('/oauth/authorize', params=authorization(), follow_redirects=False)
    assert r.status_code == 303
    assert r.headers['location'].startswith('https://speakrecall.onrender.com/#mcp-consent=')
    request_id = r.headers['location'].split('=')[-1]
    own = {'Authorization': 'Bearer own-supabase-session'}
    assert c.post('/api/v1/mcp/consent', json={'request_id': request_id, 'approve': True}).status_code == 401
    r = c.post('/api/v1/mcp/consent', headers=own, json={'request_id': request_id, 'approve': True})
    callback = parse_qs(urlparse(r.json()['redirect_url']).query)
    assert callback['iss'] == [BASE] and callback['state'] == ['client-state']
    code = callback['code'][0]
    data = {'grant_type': 'authorization_code', 'client_id': CLIENT, 'redirect_uri': CALLBACK,
            'resource': RESOURCE, 'code': code, 'code_verifier': 'v'*43}
    token = c.post('/oauth/token', data=data)
    assert token.status_code == 200 and token.headers['cache-control'] == 'no-store'
    access = token.json()['access_token']
    assert token.json()['expires_in'] == 3600 and token.json()['scope'] == SCOPE
    call = c.post('/mcp', headers=headers(access), json={'jsonrpc': '2.0', 'id': 7, 'method': 'tools/call',
                  'params': {'name': 'save_phrases', 'arguments': {'items': [{'english': 'Test.', 'japanese': 'テスト。'}]}}})
    assert call.json()['result']['structuredContent'] == {'status': 'saved', 'card_id': CARD}
    assert call.json()['result']['isError'] is False
    assert not any(code in str(body) or access in str(body) or 'own-supabase-session' in str(body) for _, body in gateway)
    decide = next(body for name, body in gateway if name.endswith('_decide'))
    assert decide['p_user'] == OWNER and decide['p_code_hash'] == digest(code)
    save = next(body for name, body in gateway if name.endswith('_save'))
    assert set(save) == {'p_token_hash', 'p_resource', 'p_payload'}
    assert save['p_token_hash'] == digest(access)


def test_retired_client_cannot_exchange_or_be_approved(gateway, monkeypatch):
    c = client()
    data = {'grant_type': 'authorization_code', 'client_id': 'speakrecall-claude', 'redirect_uri': 'https://claude.ai/api/mcp/auth_callback',
            'resource': RESOURCE, 'code': 'c'*43, 'code_verifier': 'v'*43}
    assert c.post('/oauth/token', data=data).json()['error'] == 'invalid_client'
    async def rpc(self, name, body, user=None):
        return {'status': 'pending', 'client': 'claude'}
    monkeypatch.setattr(SupabaseGateway, 'rpc', rpc)
    assert c.get(f'/api/v1/mcp/consent/{uuid4()}', headers={'Authorization': 'Bearer own-supabase-session'}).status_code == 410
    assert not any('exchange' in name for name, _ in gateway)


def test_denial_returns_error_no_authorization_code(gateway):
    r = client().post('/api/v1/mcp/consent', headers={'Authorization': 'Bearer own-supabase-session'},
                      json={'request_id': str(uuid4()), 'approve': False})
    query = parse_qs(urlparse(r.json()['redirect_url']).query)
    assert query['error'] == ['access_denied'] and 'code' not in query


def test_mcp_rejects_supabase_session_or_missing_token(gateway):
    c = client()
    for token in ('own-supabase-session', ''):
        r = c.post('/mcp', headers=headers(token), json={})
        assert r.status_code == 401 and 'resource_metadata=' in r.headers['www-authenticate']
    assert gateway == []


def test_mcp_protocol_and_schema_prevent_wrong_owner_or_bulk_save(gateway):
    c = client()
    tools = c.post('/mcp', headers=headers(), json={'jsonrpc': '2.0', 'id': 1, 'method': 'tools/list'}).json()['result']['tools']
    assert [t['name'] for t in tools] == ['save_phrases', 'save_conversation_phrases', 'get_capture_preferences']
    assert tools[0]['annotations']['idempotentHint'] is True
    for args in ({'items': []}, {'items': [{'english': 'a', 'japanese': 'b'}]*2},
                 {'items': [{'english': 'a', 'japanese': 'b', 'user_id': str(uuid4())}]},
                 {'items': [{'english': ' ', 'japanese': 'b'}]}, {'items': [{'english': 'a'*2001, 'japanese': 'b'}]}):
        r = c.post('/mcp', headers=headers(), json={'jsonrpc': '2.0', 'id': 2, 'method': 'tools/call', 'params': {'name': 'save_phrases', 'arguments': args}})
        assert r.json()['error']['code'] == -32602
    assert not any(name.endswith('_save') for name, _ in gateway)
    assert c.post('/mcp', headers={**headers(), 'Origin': 'https://evil.example'}, json={}).status_code == 403
    assert c.post('/mcp', headers=headers(), json={'jsonrpc':'2.0','method':'notifications/initialized'}).status_code == 202
    assert c.get('/mcp', headers=headers()).status_code == 405
    assert c.post('/mcp', headers=headers(), content='x'*16001).status_code == 415


def test_failed_or_expired_save_never_reports_success(gateway, monkeypatch):
    original = SupabaseGateway.rpc
    async def rpc(self, name, body, user=None):
        if name.endswith('_save'): raise failure(503, 'database_error', 'secret provider detail')
        return await original(self, name, body, user)
    monkeypatch.setattr(SupabaseGateway, 'rpc', rpc)
    r = client().post('/mcp', headers=headers(), json={'jsonrpc':'2.0','id':1,'method':'tools/call',
        'params':{'name':'save_phrases','arguments':{'items':[{'english':'A','japanese':'あ'}]}}})
    assert r.json()['result']['isError'] is True
    assert 'secret provider detail' not in r.text


def test_opaque_mcp_token_cannot_use_general_card_api(monkeypatch):
    # General APIs verify against Supabase Auth; the dedicated token is opaque.
    import httpx
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx,'AsyncClient',lambda **kw: original(transport=httpx.MockTransport(lambda request: httpx.Response(401)),**kw))
    assert client().get('/api/v1/cards',headers=headers()).status_code == 401
