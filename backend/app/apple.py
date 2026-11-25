"""Ends a person's Sign in with Apple link when their account is deleted.

The app asks Apple for a fresh one-time code at that moment, so no Apple token is ever stored here.
"""
import time

import httpx
import jwt

from app.config import Settings
from app.phrases import failure

APPLE = 'https://appleid.apple.com'


def client_secret(settings: Settings) -> str:
    now = int(time.time())
    return jwt.encode({'iss': settings.apple_team_id, 'iat': now, 'exp': now + 300, 'aud': APPLE, 'sub': settings.apple_client_id},
        settings.apple_private_key.get_secret_value().replace('\\n', '\n'), algorithm='ES256', headers={'kid': settings.apple_key_id})


def refused():
    return failure(503, 'apple_revoke_failed', 'Appleとの連携を解除できませんでした。もう一度お試しください。')


async def revoke(settings: Settings, code: str, subject: str):
    """The code must belong to the same Apple account as the signed-in user. Neither code nor token is logged."""
    try:
        secret = client_secret(settings)
        form = {'client_id': settings.apple_client_id, 'client_secret': secret}
        async with httpx.AsyncClient(timeout=15) as client:
            issued = await client.post(APPLE + '/auth/token', data={**form, 'code': code, 'grant_type': 'authorization_code'})
            if issued.status_code != 200: raise ValueError('code')
            tokens = issued.json()
            # Apple sent this directly over TLS, so its claims are read without fetching the signing keys.
            claims = jwt.decode(tokens['id_token'], options={'verify_signature': False})
            if claims['iss'] != APPLE or claims['aud'] != settings.apple_client_id: raise ValueError('claims')
            if claims['sub'] != subject:
                raise failure(409, 'apple_account_mismatch', 'ログインに使ったApple Accountで確認してください。')
            ended = await client.post(APPLE + '/auth/revoke', data={**form, 'token': tokens['refresh_token'], 'token_type_hint': 'refresh_token'})
            if ended.status_code != 200: raise ValueError('revoke')
    except (httpx.HTTPError, jwt.PyJWTError, ValueError, KeyError, TypeError):
        raise refused() from None
