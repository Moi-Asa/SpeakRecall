import pytest

from app.ai_cost import CostGuard


def pytest_configure(config):
    config.addinivalue_line('markers', 'real_cost_guard: use the real CostGuard with the test fake database')


@pytest.fixture(autouse=True)
def allow_cost_reservations(request, monkeypatch):
    """Older tests fake only the RPCs they check. Budget reservations are tested in test_ai_cost.py."""
    if request.node.get_closest_marker('real_cost_guard'):
        yield None
        return
    calls = []

    async def reserve(self, *, user_id, feature, model, amount, request_id=None):
        calls.append(('reserve', feature, model, amount))
        return str(request_id or 'cost-test'), 'free', self.settings.openai_key('free')

    async def settle(self, request_id, *, success, cost, usage, error=None):
        calls.append(('settle', success, cost, error))

    monkeypatch.setattr(CostGuard, 'reserve', reserve)
    monkeypatch.setattr(CostGuard, 'settle', settle)
    yield calls
