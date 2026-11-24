"""Save-only MCP prototype with isolated, opaque OAuth 2.1/PKCE credentials.

No Supabase token leaves the first-party consent flow. Database RPCs persist
hashes only and atomically consume codes and deduplicate committed cards.
"""
import base64
import hashlib
import json
import re
import secrets
from pathlib import Path
from typing import NamedTuple
from urllib.parse import parse_qsl, urlencode
from uuid import UUID, uuid4

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse, Response, PlainTextResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.cloud import CloudUser
from app.mcp_phrase import Phrase
from app.conversation_capture import (CAPTURE_INSTRUCTIONS, ConversationCapture, capture_tool,
                                     CapturePreferenceInput, NoArguments, preference_tool, preference_guidance)

CLIENT = 'speakrecall-chatgpt'
CALLBACK = 'https://chatgpt.com/connector_platform_oauth_redirect'
CLAUDE_CLIENT = 'speakrecall-claude'
CLAUDE_CALLBACK = 'https://claude.ai/api/mcp/auth_callback'
SCOPE = 'phrases:write'
VERSION = '2025-11-25'
CHALLENGE_FILE = Path(__file__).resolve().parents[1] / 'public' / 'openai-apps-challenge'
INSTRUCTIONS = CAPTURE_INSTRUCTIONS + (
    'Explicit individual save requests still use save_phrases, exactly one item per call. '
    'A previous successful save must not be described as a new save on duplicate. '
    'A deleted-card result is not a successful save.'
)


class Client(NamedTuple):
    key: str  # Stored with the grant; also the import source of saved cards.
    name: str
    callback: str


# Pre-registered public clients. Each code returns only to its own callback.
CLIENTS = {
    CLIENT: Client('chatgpt', 'ChatGPT', CALLBACK),
    CLAUDE_CLIENT: Client('claude', 'Claude', CLAUDE_CALLBACK),
}


def stored_client(result) -> Client:
    # Databases without the Claude migration hold ChatGPT grants only.
    key = result.get('client', 'chatgpt')
    for client in CLIENTS.values():
        if client.key == key:
            return client
    raise HTTPException(503, 'MCP configuration required')


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def challenge(verifier: str) -> str:
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()


class SaveInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    items: list[Phrase] = Field(min_length=1, max_length=1)


class Decision(BaseModel):
    model_config = ConfigDict(extra='forbid')
    request_id: UUID
    approve: bool


def register_mcp(app, settings, cloud):
    issuer = settings.mcp_public_url.rstrip('/')
    resource = issuer + '/mcp'
    frontend = settings.mcp_frontend_url.rstrip('/')

    def enabled():
        if not settings.mcp_enabled:
            raise HTTPException(404, 'MCP is not enabled')
        if not issuer.startswith('https://') or not frontend.startswith('https://') or not settings.supabase_configured:
            raise HTTPException(503, 'MCP configuration required')

    def response(body, status=200, headers=None):
        return JSONResponse(body, status_code=status, headers={'Cache-Control': 'no-store', 'Pragma': 'no-cache', **(headers or {})})

    def oauth_error(code, status=400):
        return response({'error': code}, status)

    @app.get('/.well-known/openai-apps-challenge',include_in_schema=False)
    async def domain_challenge():
        enabled()
        try:
            value=CHALLENGE_FILE.read_text(encoding='utf-8').strip()
        except OSError:
            raise HTTPException(404,'Verification challenge is not configured') from None
        if not re.fullmatch(r'[A-Za-z0-9_-]{20,200}',value):
            raise HTTPException(404,'Verification challenge is not configured')
        return PlainTextResponse(value,headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})

    def auth_error():
        return response({'error': 'invalid_token', 'message': 'SpeakRecallとの接続が切れました。再接続してください。'}, 401,
                        {'WWW-Authenticate': f'Bearer resource_metadata="{issuer}/.well-known/oauth-protected-resource", scope="{SCOPE}"'})

    async def rpc(name, body):
        try:
            return await cloud.rpc('speakrecall_mcp_' + name, body)
        except HTTPException:
            # Do not leak database/provider errors, credentials or phrase contents.
            raise HTTPException(503, 'SpeakRecallに接続できません。しばらくしてから再試行してください。') from None

    async def limited_body(request, limit=16000):
        chunks = bytearray()
        async for chunk in request.stream():
            chunks.extend(chunk)
            if len(chunks) > limit:
                raise HTTPException(413, 'Request too large')
        return bytes(chunks)

    @app.get('/.well-known/oauth-protected-resource')
    @app.get('/.well-known/oauth-protected-resource/mcp')
    async def protected_resource():
        enabled()
        return response({'resource': resource, 'authorization_servers': [issuer], 'scopes_supported': [SCOPE], 'bearer_methods_supported': ['header']})

    @app.get('/.well-known/oauth-authorization-server')
    async def authorization_metadata():
        enabled()
        return response({'issuer': issuer, 'authorization_endpoint': issuer + '/oauth/authorize',
                         'token_endpoint': issuer + '/oauth/token', 'response_types_supported': ['code'],
                         'grant_types_supported': ['authorization_code'], 'code_challenge_methods_supported': ['S256'],
                         'token_endpoint_auth_methods_supported': ['none'], 'scopes_supported': [SCOPE],
                         'authorization_response_iss_parameter_supported': True})

    @app.get('/oauth/authorize')
    async def authorize(request: Request):
        enabled()
        query = request.query_params
        required = {'response_type', 'client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state'}
        if any(len(query.getlist(k)) != 1 for k in required) or any(len(query.getlist(k)) > 1 for k in ('resource', 'scope')):
            return oauth_error('invalid_request')
        client = CLIENTS.get(query['client_id'])
        if client is None or query['redirect_uri'] != client.callback:
            return oauth_error('invalid_client')  # Never redirect to an unverified URI.
        # One resource and one scope exist, so an omitted value can only mean these.
        if query.get('resource', resource) != resource:
            return oauth_error('invalid_target')
        if query.get('scope', SCOPE) != SCOPE:
            return oauth_error('invalid_scope')
        if (query['response_type'] != 'code' or query['code_challenge_method'] != 'S256'
                or not re.fullmatch(r'[A-Za-z0-9_-]{43}', query['code_challenge']) or not 1 <= len(query['state']) <= 1024):
            return oauth_error('invalid_request')
        body = {'p_id': str(uuid4()), 'p_challenge': query['code_challenge'], 'p_state': query['state'], 'p_resource': resource}
        if client.key == 'chatgpt':
            result = await rpc('begin', body)
        else:
            result = await rpc('begin_client', {**body, 'p_client': client.key})
        if result.get('status') != 'pending':
            return oauth_error('temporarily_unavailable', 429)
        # Fragment survives first-party Google/OTP login via sessionStorage,
        # and is not sent to the static host or in the Referer header.
        return RedirectResponse(frontend + '/#mcp-consent=' + result['id'], status_code=303,
                                headers={'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'})

    @app.get('/api/v1/mcp/consent/{request_id}')
    async def consent_details(request_id: UUID, request: Request):
        enabled()
        await cloud.user(request)
        result = await rpc('details', {'p_id': str(request_id)})
        if result.get('status') != 'pending':
            return response({'error': 'expired_request'}, 410)
        client = stored_client(result)
        return response({'request_id': str(request_id), 'client_name': client.name, 'scope': SCOPE, 'redirect_uri': client.callback})

    @app.post('/api/v1/mcp/consent')
    async def consent(request: Request, data: Decision):
        enabled()
        user = await cloud.user(request)
        code = secrets.token_urlsafe(32)
        result = await rpc('decide', {'p_id': str(data.request_id), 'p_user': user.id, 'p_approve': data.approve, 'p_code_hash': digest(code)})
        if result.get('status') not in ('approved', 'denied'):
            return response({'error': 'expired_request'}, 410)
        params = {'iss': issuer, 'state': result['state']}
        params.update({'code': code} if data.approve else {'error': 'access_denied'})
        return response({'redirect_url': stored_client(result).callback + '?' + urlencode(params)})

    @app.post('/api/v1/mcp/disconnect')
    async def disconnect(request: Request):
        enabled()
        user = await cloud.user(request)
        await rpc('revoke', {'p_user': user.id})
        return response({'status': 'disconnected'})

    @app.get('/api/v1/mcp/capture-preferences')
    async def get_capture_preference(request: Request):
        enabled()
        user = await cloud.user(request)
        return response(await rpc('capture_preferences', {'p_user': user.id}))

    @app.put('/api/v1/mcp/capture-preferences')
    async def set_capture_preference(request: Request, data: CapturePreferenceInput):
        enabled()
        user = await cloud.user(request)
        result = await rpc('set_capture_preferences', {'p_user': user.id, 'p_enabled': data.enabled})
        if not isinstance(result.get('enabled'), bool):
            raise HTTPException(503, '設定を保存できませんでした。')
        return response(result)

    @app.post('/oauth/token')
    async def token(request: Request):
        enabled()
        if request.headers.get('content-type', '').split(';')[0] != 'application/x-www-form-urlencoded':
            return oauth_error('invalid_request')
        try:
            pairs = parse_qsl((await limited_body(request, 4096)).decode(), keep_blank_values=True, max_num_fields=12)
        except (UnicodeError, ValueError):
            return oauth_error('invalid_request')
        data = dict(pairs)
        client = CLIENTS.get(data.get('client_id'))
        if len(data) != len(pairs) or request.headers.get('Authorization') or client is None:
            return oauth_error('invalid_client')
        if data.get('grant_type') != 'authorization_code':
            return oauth_error('unsupported_grant_type')
        if data.get('resource', resource) != resource:
            return oauth_error('invalid_target')
        if (data.get('redirect_uri') != client.callback or not re.fullmatch(r'[A-Za-z0-9._~-]{43,128}', data.get('code_verifier', ''))
                or not re.fullmatch(r'[A-Za-z0-9_-]{43}', data.get('code', ''))):
            return oauth_error('invalid_grant')
        access = 'sr_mcp_' + secrets.token_urlsafe(32)
        body = {'p_code_hash': digest(data['code']), 'p_challenge': challenge(data['code_verifier']),
                'p_resource': resource, 'p_token_hash': digest(access)}
        if client.key == 'chatgpt':
            result = await rpc('exchange', body)
        else:
            result = await rpc('exchange_client', {**body, 'p_client': client.key})
        if result.get('status') != 'issued':
            return oauth_error('invalid_grant')
        # One-hour prototype; no refresh/offline access. Reconnect after expiry.
        return response({'access_token': access, 'token_type': 'Bearer', 'expires_in': 3600, 'scope': SCOPE})

    @app.api_route('/mcp', methods=['GET', 'POST', 'DELETE'])
    async def mcp(request: Request):
        enabled()
        if request.headers.get('origin') not in (None, issuer, frontend, 'https://chatgpt.com', 'https://claude.ai'):
            return response({'error': 'invalid_origin'}, 403)
        supplied = request.headers.get('Authorization', '')
        if not re.fullmatch(r'Bearer sr_mcp_[A-Za-z0-9_-]{43}', supplied):
            return auth_error()
        token_hash = digest(supplied[7:])
        owner = await rpc('owner', {'p_token_hash': token_hash, 'p_resource': resource})
        if not owner.get('user_id'):
            return auth_error()
        status = await cloud.access(CloudUser(owner['user_id'], ''))
        if not status['allowed']:
            return response({'error': 'invite_required'}, 403)
        if request.method != 'POST':
            return Response(status_code=405, headers={'Allow': 'POST', 'Cache-Control': 'no-store'})
        if request.headers.get('content-type', '').split(';')[0] != 'application/json':
            return response({'error': 'unsupported_media_type'}, 415)
        if request.headers.get('mcp-protocol-version') not in (None, VERSION, '2025-06-18', '2026-07-28'):
            return response({'error': 'unsupported_protocol_version'}, 400)
        try:
            message = json.loads(await limited_body(request))
        except (ValueError, UnicodeError):
            return response({'jsonrpc': '2.0', 'id': None, 'error': {'code': -32700, 'message': 'Parse error'}}, 400)
        request_id = message.get('id') if isinstance(message, dict) else None

        def error(code, text):
            return response({'jsonrpc': '2.0', 'id': request_id, 'error': {'code': code, 'message': text}})

        if (not isinstance(message, dict) or message.get('jsonrpc') != '2.0' or not isinstance(message.get('method'), str)
                or (request_id is not None and (isinstance(request_id, bool) or not isinstance(request_id, (str, int))))):
            return error(-32600, 'Invalid Request')
        method = message['method']
        if 'id' not in message:
            return Response(status_code=202) if method in ('notifications/initialized', 'notifications/cancelled') else Response(status_code=400)
        params = message.get('params', {})
        if not isinstance(params, dict):
            return error(-32602, 'Invalid params')
        if method == 'initialize':
            result = {'protocolVersion': VERSION, 'capabilities': {'tools': {}}, 'serverInfo': {'name': 'SpeakRecall', 'version': '0.1.0'},
                      'instructions': INSTRUCTIONS}
        elif method == 'ping':
            result = {}
        elif method == 'tools/list':
            result = {'tools': [{'name': 'save_phrases', 'title': 'SpeakRecallにフレーズを保存',
                'description': 'Save ONE user-approved English phrase and its Japanese meaning. New imports queue background practice-material generation using the normal monthly AI allowance. Report phrase saving separately from material readiness; generation_status=pending means queued, not complete. If quota/unavailable, the phrase is still saved. Duplicates do not queue or charge again. Does not read, edit or delete existing phrases.',
                'inputSchema': SaveInput.model_json_schema(),
                'annotations': {'readOnlyHint': False, 'destructiveHint': False, 'idempotentHint': True, 'openWorldHint': False},
                'securitySchemes': [{'type': 'oauth2', 'scopes': [SCOPE]}]}, capture_tool(), preference_tool()]}
        elif method == 'tools/call':
            name = params.get('name')
            if name not in ('save_phrases', 'save_conversation_phrases', 'get_capture_preferences'):
                return error(-32602, 'Unknown tool')
            if name == 'get_capture_preferences':
                try:
                    NoArguments.model_validate(params.get('arguments', {}))
                except ValidationError:
                    return error(-32602, 'This tool takes no arguments.')
                preference = await rpc('capture_preferences', {'p_user': owner['user_id']})
                if not isinstance(preference.get('enabled'), bool):
                    raise HTTPException(503, '自動登録の設定を確認できません。')
                result = {'content': [{'type': 'text', 'text': json.dumps(preference, ensure_ascii=False)},
                                      {'type': 'text', 'text': preference_guidance(preference['enabled'])}],
                          'structuredContent': preference, 'isError': False}
                return response({'jsonrpc': '2.0', 'id': request_id, 'result': result})
            try:
                data = (SaveInput if name == 'save_phrases' else ConversationCapture).model_validate(params.get('arguments', {}))
            except ValidationError:
                return error(-32602, 'Provide exactly one english/japanese item for explicit saving. Conversation-end capture accepts 0–3 distinct items, each with reason, short user_expression and learning_point. No user_id or extra fields.')
            try:
                if name == 'save_conversation_phrases':
                    saved = await rpc('save_conversation_authorized', {'p_token_hash': token_hash, 'p_resource': resource,
                                                          'p_items': [item.model_dump() for item in data.items],
                                                          'p_authorization': data.authorization})
                else:
                    saved = await rpc('save', {'p_token_hash': token_hash, 'p_resource': resource, 'p_payload': data.items[0].model_dump()})
            except HTTPException:
                saved = {'status': 'error', 'message': '保存結果を確認できません。同じフレーズで再試行してください。重複は保存しません。'}
            if saved.get('status') == 'unauthorized':
                return auth_error()
            ok = saved.get('status') in ('saved', 'duplicate')
            if name == 'save_conversation_phrases' and saved.get('status') == 'completed':
                try:
                    rows = saved['items']
                    if not isinstance(rows, list) or len(rows) != len(data.items):
                        raise ValueError('Unexpected capture count')
                    for index, row in enumerate(rows):
                        if row['index'] != index or row['status'] not in ('saved', 'duplicate'):
                            raise ValueError('Unexpected capture result')
                        UUID(row['card_id'])
                    if saved['saved'] != sum(row['status'] == 'saved' for row in rows):
                        raise ValueError('Unexpected saved count')
                    if saved['duplicates'] != sum(row['status'] == 'duplicate' for row in rows):
                        raise ValueError('Unexpected duplicate count')
                    ok = True
                except (ValueError, TypeError, KeyError):
                    saved = {'status': 'error', 'message': '保存結果を確認できません。同じフレーズで再試行してください。'}
            if ok:
                if name == 'save_phrases':
                    try:
                        UUID(saved['card_id'])
                    except (ValueError, TypeError, KeyError):
                        saved = {'status': 'error', 'message': '保存結果を確認できません。同じフレーズで再試行してください。'}
                        ok = False
            result = {'content': [{'type': 'text', 'text': json.dumps(saved, ensure_ascii=False)}], 'structuredContent': saved, 'isError': not ok}
        else:
            return error(-32601, 'Method not found')
        return response({'jsonrpc': '2.0', 'id': request_id, 'result': result})
