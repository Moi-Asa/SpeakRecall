"""Records where a new web account came from (UTM values), once, for the signed-in account only.

Values look like campaign labels, so anything resembling an address or a long number is dropped rather than stored.
The database accepts it only for accounts created within two days (`speakrecall_record_signup_source`).
"""
import re
from datetime import datetime

from fastapi import Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

PERSONAL = re.compile(r'@|\d{7,}')
CONTROL = re.compile(r'[\x00-\x1f\x7f]')


class SignupSourceInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    source: str | None = Field(default=None, max_length=300)
    medium: str | None = Field(default=None, max_length=300)
    campaign: str | None = Field(default=None, max_length=300)
    content: str | None = Field(default=None, max_length=300)
    term: str | None = Field(default=None, max_length=300)
    referrer: str | None = Field(default=None, max_length=300)
    landing_path: str | None = Field(default=None, max_length=300)
    first_seen_at: datetime | None = None

    @field_validator('source', 'medium', 'campaign', 'content', 'term', 'referrer')
    @classmethod
    def label(cls, value):
        if value is None:
            return None
        value = CONTROL.sub('', value).strip()[:100]
        return None if not value or PERSONAL.search(value) else value

    @field_validator('landing_path')
    @classmethod
    def path(cls, value):
        if not value or not value.startswith('/'):
            return None
        # Only the path: queries and fragments may carry anything.
        return CONTROL.sub('', value.split('?', 1)[0].split('#', 1)[0])[:200]


def register_signup_source(app, settings, cloud):
    @app.post('/api/v1/signup-source')
    async def record_signup_source(request: Request, data: SignupSourceInput):
        user = await cloud.user(request)
        result = await cloud.rpc('speakrecall_record_signup_source', {
            'p_source': data.source, 'p_medium': data.medium, 'p_campaign': data.campaign, 'p_content': data.content,
            'p_term': data.term, 'p_referrer': data.referrer, 'p_landing': data.landing_path,
            'p_first_seen': data.first_seen_at.isoformat() if data.first_seen_at else None}, user=user)
        return {'status': result if isinstance(result, str) else 'recorded'}
