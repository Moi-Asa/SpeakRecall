from uuid import uuid4

from fastapi.testclient import TestClient

from app.cloud import CloudUser, SupabaseGateway
from app.main import create_app
from tests.test_cloud import config


def client(monkeypatch, result='recorded'):
    calls = []
    me = CloudUser(str(uuid4()), 'jwt')
    async def user(self, request): return me
    async def rpc(self, name, body, user=None):
        calls.append((name, body, user)); return result
    monkeypatch.setattr(SupabaseGateway, 'user', user)
    monkeypatch.setattr(SupabaseGateway, 'rpc', rpc)
    return TestClient(create_app(config())), calls, me


def test_records_with_the_users_session_and_drops_personal_values(monkeypatch):
    http, calls, me = client(monkeypatch)
    response = http.post('/api/v1/signup-source', json={
        'source': ' x ', 'medium': 'social', 'campaign': 'launch', 'content': 'someone@example.com', 'term': '09012345678',
        'referrer': 'about', 'landing_path': '/?utm_source=x&email=a@b.c', 'first_seen_at': '2026-12-03T10:00:00+09:00'})
    assert response.status_code == 200 and response.json() == {'status': 'recorded'}
    name, body, user = calls[0]
    assert name == 'speakrecall_record_signup_source' and user is me  # the account comes from the session, not the body
    assert body['p_source'] == 'x' and body['p_campaign'] == 'launch'
    assert body['p_content'] is None and body['p_term'] is None
    assert body['p_landing'] == '/'


def test_refuses_unknown_fields_and_reports_existing_accounts(monkeypatch):
    http, calls, _ = client(monkeypatch, 'existing_account')
    assert http.post('/api/v1/signup-source', json={'source': 'x', 'user_id': str(uuid4())}).status_code == 422
    assert http.post('/api/v1/signup-source', json={'source': 'x'}).json() == {'status': 'existing_account'}
