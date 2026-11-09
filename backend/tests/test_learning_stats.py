from datetime import datetime, timezone
from uuid import uuid4
import asyncio
import pytest
from fastapi.testclient import TestClient
from app.learning_stats import learning_summary, saved_learning_stats
from app.cloud import SupabaseGateway, CloudUser
from app.config import Settings
from app.main import create_app

NOW = datetime(2026, 11, 9, 3, tzinfo=timezone.utc)

def session(key, stamp):
    return {'session_id': key, 'completed_at': stamp}

def test_empty_and_same_day_duplicates():
    assert learning_summary([], [], NOW)['current_streak'] == 0
    result = learning_summary([session('a', '2026-11-09T00:00:00Z'), session('b', '2026-11-09T01:00:00Z')], [], NOW)
    assert result['current_streak'] == result['active_days'] == 1
    assert result['total_sessions'] == 2
    assert result['today_completed'] is True


def test_mirrored_reviews_are_not_counted_twice_and_server_completion_day_wins():
    result = learning_summary([session('a', '2026-11-08T15:01:00Z')], [{'event_id': 'a', 'practiced_at': '2026-11-08T14:59:00Z'}], NOW)
    assert result['total_sessions'] == 1
    assert result['days'] == [{'day': '2026-11-09', 'sessions': 1}]


def test_jst_midnight_and_current_streak_waits_until_today_ends():
    rows = [session(str(i), f'2026-11-{day:02}T15:00:00Z') for i, day in enumerate([5, 6, 7])]
    result = learning_summary(rows, [], NOW)
    assert result['current_streak'] == result['longest_streak'] == 3
    assert not result['today_completed']
    assert learning_summary(rows, [], datetime(2026, 11, 10, tzinfo=timezone.utc))['current_streak'] == 0


def test_legacy_review_and_invalid_future_timestamps():
    result = learning_summary([session('bad', 'bad'), session('naive', '2026-11-09T00:00:00'), session('future', '2026-12-01T00:00:00Z')], [{'event_id': 'old', 'practiced_at': '2026-11-08T14:59:59Z'}], NOW)
    assert result['days'] == [{'day': '2026-11-08', 'sessions': 1}]
    assert result['current_streak'] == 1


def test_all_history_paged_with_user_jwt_and_completed_filter():
    user = CloudUser(str(uuid4()), 'verified-token')
    calls = []
    class Gateway:
        async def rest(self, method, path, **kwargs):
            calls.append((method, path, kwargs))
            assert kwargs['user'] is user
            if path.startswith('review_sessions'):
                assert 'completed=eq.true' in path
                return [session(str(uuid4()), '2026-11-08T00:00:00Z') for _ in range(500 if 'offset=0' in path else 1)]
            return []
    result = asyncio.run(saved_learning_stats(Gateway(), user))
    assert result['total_sessions'] == 501
    assert any('offset=500' in path for _, path, _ in calls)


def config():
    return Settings(_env_file=None, supabase_url='https://example.supabase.co', supabase_publishable_key='sb_publishable_test', supabase_service_role_key='sb_secret_test')


def test_stats_requires_sign_in():
    with TestClient(create_app(config())) as client:
        assert client.get('/api/v1/learning/stats').status_code == 401


def test_stats_endpoint_uses_authenticated_owner_and_no_ai(monkeypatch):
    user = CloudUser(str(uuid4()), 'verified-token')
    async def verified(self, request):
        return user
    async def rest(self, method, path, **kwargs):
        assert kwargs['user'] is user
        return [session('a', '2026-11-08T00:00:00Z')] if path.startswith('review_sessions') else []
    monkeypatch.setattr(SupabaseGateway, 'user', verified)
    monkeypatch.setattr(SupabaseGateway, 'rest', rest)
    with TestClient(create_app(config())) as client:
        response = client.get('/api/v1/learning/stats?user_id=another-user')
    assert response.status_code == 200
    assert response.json()['total_sessions'] == 1
    assert 'token' not in response.text and 'session_id' not in response.text
