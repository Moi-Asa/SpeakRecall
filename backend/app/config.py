from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Literal
from pydantic import model_validator


class Settings(BaseSettings):
    environment: Literal['local','production'] = 'local'
    supabase_url: str = ''
    supabase_publishable_key: SecretStr = SecretStr('')
    supabase_service_role_key: SecretStr = SecretStr('')
    allow_local_ai: bool = False
    # Accept a database that is not invite-only. Off by default, so a mistaken setting stays closed.
    public_signup: bool = False
    material_worker_enabled: bool = False
    # Separate save-only OAuth tokens; never expose Supabase sessions to MCP clients.
    mcp_enabled: bool = False
    mcp_public_url: str = 'https://speakrecall-api.onrender.com'
    mcp_frontend_url: str = 'https://speakrecall.onrender.com'
    # Ends the Sign in with Apple link on account deletion. Empty until the key exists.
    apple_client_id: str = 'com.moiasa.speakrecall'
    apple_team_id: str = ''
    apple_key_id: str = ''
    apple_private_key: SecretStr = SecretStr('')
    material_poll_seconds: float = Field(default=2,ge=0.1,le=60)

    @property
    def apple_configured(self) -> bool:
        return bool(self.apple_client_id and self.apple_team_id and self.apple_key_id and self.apple_private_key.get_secret_value())

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_publishable_key.get_secret_value() and self.supabase_service_role_key.get_secret_value())
    # One key per OpenAI project. When either is set, each plan uses only its own key.
    # OPENAI_API_KEY alone is the old single-project setting and serves both plans until the split.
    openai_api_key: SecretStr = SecretStr('')
    openai_api_key_free: SecretStr = SecretStr('')
    openai_api_key_pro: SecretStr = SecretStr('')
    free_monthly_budget_usd: float = Field(default=30,ge=0,le=100000)
    free_monthly_alert_usd: float = Field(default=20,ge=0,le=100000)
    # 0 means Pro is limited only by its per-user limits and the OpenAI project budget.
    pro_monthly_budget_usd: float = Field(default=0,ge=0,le=1000000)
    pro_monthly_alert_usd: float = Field(default=0,ge=0,le=1000000)
    # Optional price overrides: {"model": [input, cached_input, output]} in USD per one million tokens.
    ai_prices_json: str = ''

    # App Store subscriptions (docs/business/IAP_PLAN.md). Off until Apple's root certificates and the products exist.
    app_store_enabled: bool = False
    app_store_bundle_id: str = 'com.moiasa.speakrecall'
    app_store_app_apple_id: int = 6837630604
    app_store_root_certs_dir: str = ''

    @property
    def ai_keys_separated(self) -> bool:
        return bool(self.openai_api_key_free.get_secret_value() or self.openai_api_key_pro.get_secret_value())

    def openai_key(self, plan: str) -> str:
        """The key for one plan. Never returns the other plan's key."""
        if self.ai_keys_separated:
            return (self.openai_api_key_pro if plan == 'pro' else self.openai_api_key_free).get_secret_value()
        return self.openai_api_key.get_secret_value()

    @property
    def ai_configured(self) -> bool:
        return bool(self.openai_key('free') or self.openai_key('pro'))

    @property
    def free_budget_microusd(self) -> int:
        return round(self.free_monthly_budget_usd*1_000_000)

    @property
    def free_alert_microusd(self) -> int:
        return round(self.free_monthly_alert_usd*1_000_000)

    @property
    def pro_budget_microusd(self) -> int:
        return round(self.pro_monthly_budget_usd*1_000_000)

    @property
    def pro_alert_microusd(self) -> int:
        return round(self.pro_monthly_alert_usd*1_000_000)
    openai_expression_model: str = Field(default='gpt-6-luna',min_length=1,max_length=120)
    openai_materials_model: str = Field(default='gpt-6.1-terra',min_length=1,max_length=120)
    ai_compact_materials: bool = True
    quick_suggestions: bool = True
    openai_expression_reasoning_effort: Literal['none','low','medium','high','xhigh','max'] = 'none'
    openai_materials_reasoning_effort: Literal['none','low','medium','high','xhigh','max'] = 'none'
    ai_timeout_seconds: float = Field(default=20, ge=1, le=60)
    ai_requests_per_hour: int = Field(default=30, ge=1, le=10000)
    voice_enabled: bool = False
    voice_demo_enabled: bool = False
    voice_monthly_budget_microusd: int = Field(default=0,ge=0,le=1000000000)
    openai_transcription_model: Literal['gpt-transcribe'] = 'gpt-transcribe'
    openai_voice_evaluation_model: Literal['gpt-6-luna'] = 'gpt-6-luna'

    def ai_route(self, *, materials: bool) -> tuple[str,str]:
        if materials:return self.openai_materials_model,self.openai_materials_reasoning_effort
        return self.openai_expression_model,self.openai_expression_reasoning_effort

    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ]

    @model_validator(mode='after')
    def production_settings(self):
        if self.environment=='production':
            if self.allow_local_ai or not self.supabase_configured or not self.supabase_url.startswith('https://'):
                raise ValueError('Production requires Supabase HTTPS and authenticated AI')
            if not self.cors_origins or any(not origin.startswith('https://') or '*' in origin for origin in self.cors_origins):
                raise ValueError('Production requires explicit HTTPS frontend origins')
        return self

    model_config = SettingsConfigDict(
        hide_input_in_errors=True,
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


