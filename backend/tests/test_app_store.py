"""App Store subscriptions with Apple's verifier and the database faked."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest
from appstoreserverlibrary.signed_data_verifier import VerificationException, VerificationStatus
from fastapi.testclient import TestClient

from app.app_store import PRODUCTS, subscription_state
from app.cloud import CloudUser, SupabaseGateway
from app.config import Settings
from app.main import create_app

NOW = datetime.now(timezone.utc)
ms = lambda moment: int(moment.timestamp() * 1000)


def settings(**values):
    return Settings(_env_file=None, supabase_url='https://example.supabase.co', supabase_publishable_key='sb_publishable_test',
                    supabase_service_role_key='sb_secret_test', openai_api_key='test', **{'app_store_enabled': True, **values})


def tx(owner=None, product=PRODUCTS[0], expires=timedelta(days=30), revoked=False, environment='Sandbox'):
    return SimpleNamespace(originalTransactionId='2000001', transactionId=str(uuid4().int)[:16], productId=product,
                           expiresDate=ms(NOW + expires), revocationDate=ms(NOW) if revoked else None, appAccountToken=owner,
                           environment=SimpleNamespace(value=environment), rawEnvironment=environment, signedDate=ms(NOW))


class Verifier:
    """Stands in for one SignedDataVerifier: returns what it was given, or raises like Apple's library."""
    def __init__(self, error=None): self.error, self.calls = error, []
    def _run(self, value):
        self.calls.append(value)
        if self.error: raise VerificationException(self.error)
        return value
    verify_and_decode_signed_transaction = verify_and_decode_renewal_info = verify_and_decode_notification = _run


def client(monkeypatch, verifiers, user_id, rpc_result=None, **values):
    calls = []
    async def user(self, request): return CloudUser(user_id, 'jwt')
    async def rpc(self, name, body, user=None):
        calls.append((name, body))
        if name == 'speakrecall_apply_app_store': return rpc_result or {'user': body['p_user'], 'plan': 'pro', 'status': body['p_status']}
        if name == 'speakrecall_store_status': return {'plan': 'pro', 'manual': False, 'subscription': {'product_id': PRODUCTS[0]}}
        return None
    monkeypatch.setattr(SupabaseGateway, 'user', user)
    monkeypatch.setattr(SupabaseGateway, 'rpc', rpc)
    app = create_app(settings(**values))
    app.state.app_store._verifiers = verifiers
    return TestClient(app), calls


def test_purchase_binds_to_the_signed_in_account_and_makes_pro(monkeypatch):
    me = str(uuid4())
    http, calls = client(monkeypatch, [Verifier()], me)
    signed = tx(owner=me)
    # The fake verifier hands back whatever it receives, so pass the payload object through the app layer.
    monkeypatch.setattr('app.app_store.AppStore._decode', lambda self, method, value: signed)
    response = http.post('/api/v1/purchases/app-store', headers={'Authorization': 'Bearer jwt'}, json={'signed_transaction': 'x' * 40})
    assert response.status_code == 200 and response.json()['plan'] == 'pro'
    apply = [body for name, body in calls if name == 'speakrecall_apply_app_store'][0]
    assert apply['p_user'] == me and apply['p_status'] == 'active' and apply['p_environment'] == 'Sandbox'
    assert apply['p_product'] == PRODUCTS[0]


@pytest.mark.parametrize('payload,code', [
    (lambda me: tx(owner=str(uuid4())), 'purchase_other_account'),
    (lambda me: tx(owner=me, product='com.other.app.coins'), 'invalid_purchase'),
])
def test_purchase_of_another_account_or_product_is_refused(monkeypatch, payload, code):
    me = str(uuid4())
    http, calls = client(monkeypatch, [Verifier()], me)
    monkeypatch.setattr('app.app_store.AppStore._decode', lambda self, method, value: payload(me))
    response = http.post('/api/v1/purchases/app-store', json={'signed_transaction': 'x' * 40})
    assert response.json()['detail']['code'] == code
    assert not [name for name, _ in calls if name == 'speakrecall_apply_app_store']


def test_database_refuses_a_subscription_owned_by_another_account(monkeypatch):
    me = str(uuid4())
    http, _ = client(monkeypatch, [Verifier()], me, rpc_result={'error': 'owned_by_other'})
    monkeypatch.setattr('app.app_store.AppStore._decode', lambda self, method, value: tx(owner=None))
    assert http.post('/api/v1/purchases/app-store', json={'signed_transaction': 'x' * 40}).json()['detail']['code'] == 'purchase_other_account'


def test_forged_data_is_refused_and_sandbox_is_tried_after_production(monkeypatch):
    me = str(uuid4())
    forged = Verifier(VerificationStatus.VERIFICATION_FAILURE)
    http, calls = client(monkeypatch, [forged, Verifier()], me)
    response = http.post('/api/v1/purchases/app-store', json={'signed_transaction': 'x' * 40})
    assert response.status_code == 400 and response.json()['detail']['code'] == 'invalid_purchase'
    assert not calls or all(name != 'speakrecall_apply_app_store' for name, _ in calls)
    # Wrong environment on Production moves on to Sandbox, which accepts it.
    production, sandbox = Verifier(VerificationStatus.INVALID_ENVIRONMENT), Verifier()
    store = client(monkeypatch, [production, sandbox], me)[0].app.state.app_store
    assert store._decode('verify_and_decode_signed_transaction', 'signed') == 'signed'
    assert production.calls and sandbox.calls


def test_no_root_certificates_means_no_plan_change(monkeypatch, tmp_path):
    me = str(uuid4())
    http, calls = client(monkeypatch, None, me, app_store_root_certs_dir=str(tmp_path))
    response = http.post('/api/v1/purchases/app-store', json={'signed_transaction': 'x' * 40})
    assert response.status_code == 503 and response.json()['detail']['code'] == 'store_not_configured'


def test_disabled_store_refuses_purchases_and_notifications(monkeypatch):
    http, _ = client(monkeypatch, [Verifier()], str(uuid4()), app_store_enabled=False)
    assert http.post('/api/v1/purchases/app-store', json={'signed_transaction': 'x' * 40}).status_code == 503
    assert http.post('/api/v1/app-store/notifications', json={'signedPayload': 'x' * 40}).status_code == 503


@pytest.mark.parametrize('kind,transaction,renewal,status', [
    ('DID_RENEW', dict(), None, 'active'),
    ('EXPIRED', dict(expires=timedelta(days=-1)), None, 'expired'),
    ('REFUND', dict(), None, 'revoked'),
    ('DID_FAIL_TO_RENEW', dict(expires=timedelta(hours=-1)), dict(isInBillingRetryPeriod=True, gracePeriodExpiresDate=ms(NOW + timedelta(days=3))), 'grace'),
    ('DID_FAIL_TO_RENEW', dict(expires=timedelta(hours=-1)), dict(isInBillingRetryPeriod=True, gracePeriodExpiresDate=None), 'billing_retry'),
])
def test_notifications_follow_the_owner_in_the_token(monkeypatch, kind, transaction, renewal, status):
    owner = str(uuid4())
    http, calls = client(monkeypatch, [Verifier()], str(uuid4()))
    note = SimpleNamespace(notificationType=SimpleNamespace(name=kind), rawNotificationType=kind, signedDate=ms(NOW),
                           data=SimpleNamespace(signedTransactionInfo='tx', signedRenewalInfo='renewal' if renewal else None))
    decoded = {'verify_and_decode_notification': note, 'verify_and_decode_signed_transaction': tx(owner=owner, **transaction),
               'verify_and_decode_renewal_info': SimpleNamespace(appAccountToken=owner, rawAutoRenewStatus=0, **(renewal or {}))}
    monkeypatch.setattr('app.app_store.AppStore._decode', lambda self, method, value: decoded[method])
    assert http.post('/api/v1/app-store/notifications', json={'signedPayload': 'x' * 40}).status_code == 200
    apply = [body for name, body in calls if name == 'speakrecall_apply_app_store'][0]
    assert apply['p_user'] == owner and apply['p_status'] == status
    assert apply['p_auto_renew'] in (None, False)


def test_test_notification_changes_nothing(monkeypatch):
    http, calls = client(monkeypatch, [Verifier()], str(uuid4()))
    note = SimpleNamespace(notificationType=SimpleNamespace(name='TEST'), rawNotificationType='TEST', signedDate=ms(NOW), data=None)
    monkeypatch.setattr('app.app_store.AppStore._decode', lambda self, method, value: note)
    assert http.post('/api/v1/app-store/notifications', json={'signedPayload': 'x' * 40}).json() == {'received': True}
    assert not calls


def test_state_rules():
    assert subscription_state(tx(), None)[0] == 'active'
    assert subscription_state(tx(revoked=True), None)[0] == 'revoked'
    assert subscription_state(tx(expires=timedelta(seconds=-1)), None)[0] == 'expired'
    assert subscription_state(tx(), SimpleNamespace(rawAutoRenewStatus=1, gracePeriodExpiresDate=None, isInBillingRetryPeriod=False))[2] is True


def test_bundled_apple_root_certificates_build_both_verifiers():
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes
    from pathlib import Path
    from app.app_store import AppStore
    folder = Path(__file__).resolve().parents[1] / 'app' / 'apple_certs'
    g3 = x509.load_der_x509_certificate((folder / 'AppleRootCA-G3.cer').read_bytes())
    # Apple Root CA - G3, as published at apple.com/certificateauthority.
    assert g3.fingerprint(hashes.SHA256()).hex().upper() == '63343ABFB89A6A03EBB57E9B3F5FA7BE7C4F5C756F3017B3A8C488C3653E9179'
    assert len(AppStore(Settings(_env_file=None), None).verifiers()) == 2
