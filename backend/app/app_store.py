"""SpeakRecall Pro sold as App Store auto-renewable subscriptions.

Only data signed by Apple changes a plan: every transaction and notification is checked against
Apple's root certificates with Apple's own library before `speakrecall_apply_app_store` runs.
The app sends the signed transaction it got from StoreKit; Apple sends renewals, expiries and refunds
to the notification endpoint. The account comes from `appAccountToken` (set to the user id when buying).
Nothing here stores receipts, prices or payment details.
"""
import asyncio
import logging
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from fastapi import Request
from pydantic import BaseModel, ConfigDict, Field

from app.phrases import failure

logger = logging.getLogger('speakrecall.app_store')

PRODUCTS = ('com.moiasa.speakrecall.pro.monthly', 'com.moiasa.speakrecall.pro.yearly')
REVOKING = ('REFUND', 'REVOKE')


class PurchaseInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    signed_transaction: str = Field(min_length=20, max_length=20000)


class NotificationInput(BaseModel):
    model_config = ConfigDict(extra='ignore')
    signedPayload: str = Field(min_length=20, max_length=60000)


def _ms(value):
    return None if value is None else datetime.fromtimestamp(value / 1000, timezone.utc)


def _account(token):
    try:
        return str(UUID(str(token))) if token else None
    except ValueError:
        return None


def subscription_state(tx, renewal=None, notification_type=None, now=None):
    """(status, expires_at, auto_renew) from Apple's decoded transaction, renewal info and notification type."""
    now = now or datetime.now(timezone.utc)
    expires = _ms(getattr(tx, 'expiresDate', None))
    grace = _ms(getattr(renewal, 'gracePeriodExpiresDate', None)) if renewal else None
    retrying = bool(getattr(renewal, 'isInBillingRetryPeriod', False)) if renewal else False
    auto = None
    if renewal is not None and getattr(renewal, 'rawAutoRenewStatus', None) is not None:
        auto = renewal.rawAutoRenewStatus == 1
    if getattr(tx, 'revocationDate', None) or notification_type in REVOKING:
        return 'revoked', expires, auto
    if expires and expires > now:
        return 'active', expires, auto
    if grace and grace > now and retrying:
        return 'grace', grace, auto
    if retrying:
        return 'billing_retry', expires, auto
    return 'expired', expires, auto


class AppStore:
    def __init__(self, settings, cloud, verifiers=None):
        self.settings, self.cloud = settings, cloud
        self._verifiers = verifiers

    def verifiers(self):
        """Production first, then Sandbox (TestFlight and App Review buy in Sandbox)."""
        if self._verifiers is None:
            from appstoreserverlibrary.models.Environment import Environment
            from appstoreserverlibrary.signed_data_verifier import SignedDataVerifier
            folder = Path(self.settings.app_store_root_certs_dir or Path(__file__).parent / 'apple_certs')
            roots = [path.read_bytes() for path in sorted(folder.glob('*.cer'))] if folder.is_dir() else []
            if not roots:
                return []
            online = self.settings.environment == 'production'
            self._verifiers = [
                SignedDataVerifier(roots, online, Environment.PRODUCTION, self.settings.app_store_bundle_id, self.settings.app_store_app_apple_id),
                SignedDataVerifier(roots, online, Environment.SANDBOX, self.settings.app_store_bundle_id),
            ]
        return self._verifiers

    def _decode(self, method, signed):
        from appstoreserverlibrary.signed_data_verifier import VerificationException, VerificationStatus
        verifiers = self.verifiers()
        if not verifiers:
            raise failure(503, 'store_not_configured', '購入の確認を準備しています。しばらくしてからお試しください。')
        last = None
        for verifier in verifiers:
            try:
                return getattr(verifier, method)(signed)
            except VerificationException as error:
                last = error
                if error.status != VerificationStatus.INVALID_ENVIRONMENT:
                    break
        retry = last is not None and last.status == VerificationStatus.RETRYABLE_VERIFICATION_FAILURE
        logger.warning('app_store_verification_failed status=%s', getattr(getattr(last, 'status', None), 'name', 'unknown'))
        raise failure(503 if retry else 400, 'store_unavailable' if retry else 'invalid_purchase',
                      '購入を確認できませんでした。しばらくしてから「購入を復元」をお試しください。')

    async def decode(self, method, signed):
        # Online certificate checks make network calls; keep them off the event loop.
        return await asyncio.to_thread(self._decode, method, signed)

    async def apply(self, user_id, tx, renewal=None, notification_type=None, signed_at=None):
        if tx.productId not in PRODUCTS:
            return {'ignored': 'product'}
        status, expires, auto = subscription_state(tx, renewal, notification_type)
        environment = getattr(getattr(tx, 'environment', None), 'value', None) or tx.rawEnvironment
        return await self.cloud.rpc('speakrecall_apply_app_store', {
            'p_user': user_id, 'p_original': str(tx.originalTransactionId), 'p_transaction': str(tx.transactionId),
            'p_product': tx.productId, 'p_environment': environment, 'p_status': status,
            'p_expires': expires.isoformat() if expires else None, 'p_auto_renew': auto,
            'p_signed': (_ms(signed_at) or _ms(tx.signedDate) or datetime.now(timezone.utc)).isoformat()})

    async def purchase(self, user, signed):
        tx = await self.decode('verify_and_decode_signed_transaction', signed)
        owner = _account(tx.appAccountToken)
        if owner and owner != user.id:
            raise failure(409, 'purchase_other_account', 'この購入は別のSpeakRecallアカウントで使われています。そのアカウントでログインしてください。')
        if tx.productId not in PRODUCTS:
            raise failure(400, 'invalid_purchase', '購入を確認できませんでした。')
        result = await self.apply(user.id, tx)
        if isinstance(result, dict) and result.get('error') == 'owned_by_other':
            raise failure(409, 'purchase_other_account', 'この購入は別のSpeakRecallアカウントで使われています。そのアカウントでログインしてください。')
        if not isinstance(result, dict) or result.get('error'):
            raise failure(503, 'store_unavailable', '購入を反映できませんでした。しばらくしてから「購入を復元」をお試しください。')
        return await self.status(user)

    async def notification(self, signed):
        note = await self.decode('verify_and_decode_notification', signed)
        kind = getattr(note.notificationType, 'name', None) or note.rawNotificationType
        data = note.data
        if kind == 'TEST' or data is None or not data.signedTransactionInfo:
            return {'received': True}
        tx = await self.decode('verify_and_decode_signed_transaction', data.signedTransactionInfo)
        renewal = await self.decode('verify_and_decode_renewal_info', data.signedRenewalInfo) if data.signedRenewalInfo else None
        owner = _account(tx.appAccountToken) or (_account(renewal.appAccountToken) if renewal else None)
        result = await self.apply(owner, tx, renewal, kind, note.signedDate)
        if isinstance(result, dict) and result.get('error') == 'unknown_user':
            # The account was deleted; keep the store record without it.
            result = await self.apply(None, tx, renewal, kind, note.signedDate)
        if isinstance(result, dict) and result.get('error') not in (None, 'owned_by_other'):
            raise failure(503, 'store_unavailable', 'Not applied')
        logger.info('app_store_notification type=%s', kind)
        return {'received': True}

    async def status(self, user):
        result = await self.cloud.rpc('speakrecall_store_status', {'p_user': user.id})
        return result if isinstance(result, dict) else {'plan': 'free', 'manual': False, 'subscription': None}


async def sweep_expired(settings, cloud, every=900):
    """Closes Pro for periods that ended without a message from Apple."""
    while True:
        try:
            await cloud.rpc('speakrecall_expire_store_plans', {})
        except Exception:
            logger.warning('app_store_sweep_failed')
        await asyncio.sleep(every)


def register_app_store(app, settings, cloud):
    store = AppStore(settings, cloud)
    app.state.app_store = store

    def enabled():
        if not settings.app_store_enabled:
            raise failure(503, 'store_not_configured', '購入の確認を準備しています。しばらくしてからお試しください。')

    @app.get('/api/v1/purchases/status')
    async def purchase_status(request: Request):
        return await store.status(await cloud.user(request))

    @app.post('/api/v1/purchases/app-store')
    async def verify_purchase(request: Request, data: PurchaseInput):
        user = await cloud.user(request)
        enabled()
        return await store.purchase(user, data.signed_transaction)

    @app.post('/api/v1/app-store/notifications')
    async def app_store_notification(data: NotificationInput):
        enabled()
        return await store.notification(data.signedPayload)
