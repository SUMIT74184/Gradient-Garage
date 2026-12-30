from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "development"
    # Neon: use the pooled string (host contains "-pooler") here. Plain postgres:// and
    # postgresql:// strings, as Neon and Vercel's Neon integration give them, are accepted.
    database_url: str = "postgresql+psycopg://gg:gg@127.0.0.1:5433/gg"
    # Neon: the direct (non-pooled) string, used by Alembic migrations. Falls back to DATABASE_URL.
    database_url_unpooled: str = ""

    @field_validator("database_url", "database_url_unpooled")
    @classmethod
    def _psycopg_driver(cls, v: str) -> str:
        # SQLAlchemy would otherwise pick psycopg2, which isn't installed
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    @property
    def migration_database_url(self) -> str:
        return self.database_url_unpooled or self.database_url

    # Shared secret between the website server and this API. Required for the OAuth
    # sign-in endpoint (the website vouches for the GitHub/Google identity).
    internal_api_secret: str = ""

    # Public URL of the website, used for links in emails
    app_url: str = "http://localhost:3000"
    site_name: str = "Gradient Garage"

    # Outgoing email over SMTP (works with Resend, Postmark, Brevo, Mailgun, Gmail…).
    # When SMTP_HOST is empty, emails are written to OUTBOX_DIR as .eml files instead.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    # "starttls" (port 587), "ssl" (port 465) or "none"
    smtp_security: str = "starttls"
    email_from: str = "Gradient Garage <no-reply@localhost>"
    # Send through Resend's HTTPS API instead of SMTP (hosts that block SMTP ports, such as
    # Render's free plan). Takes precedence over SMTP_HOST when set.
    resend_api_key: str = ""
    outbox_dir: str = "outbox"

    # Public sign-up
    allow_signup: bool = True
    verify_hours: int = 48
    # Verification / reset emails per address per hour
    email_hourly_limit: int = 3

    session_days: int = 30
    invite_days: int = 7
    reset_hours: int = 24
    min_password_length: int = 10
    # Failed password attempts allowed per email (and per IP) in the window
    login_max_failures: int = 5
    login_window_minutes: int = 15

    # Where uploaded images are kept: "local" (MEDIA_DIR on disk) or "database" (a Postgres
    # table, for hosts without a persistent disk such as Render's free plan). Served at /media/<key>.
    media_storage: str = "local"
    media_dir: str = "media"
    max_upload_mb: int = 10

    # Git repositories. Switch off on hosts without a persistent disk (Render's free plan): new
    # repos and imports are refused, since the folders would vanish on the next restart.
    repos_enabled: bool = True
    # Bare repos, one folder per repo id
    repos_dir: str = "repos"
    # Largest single file allowed in a repo (push or browser upload). Bigger files wait for LFS.
    repo_max_file_mb: int = 50
    # Largest single push (the pack git sends)
    repo_max_push_mb: int = 500
    # Repos one account can own
    repo_max_per_user: int = 200

    # Importing repos from GitHub / GitLab / Hugging Face (docs/import-plan.md)
    # Largest repo that can be imported (MB on disk after the fetch)
    import_max_mb: float = 500
    import_timeout_minutes: float = 15
    # Imports running at once, server-wide
    import_concurrency: int = 2
    # Imports one member can start per 24 hours
    import_daily_limit: int = 10
    # Branches + tags
    import_max_refs: int = 5000
    # Extra hosts to import from (self-hosted GitLab / Gitea), comma-separated, e.g. "git.example.org"
    import_extra_hosts: str = ""
    # Run the import worker thread in this process (tests switch it off and run jobs directly)
    import_worker: bool = True
    # TESTS ONLY: allow http://127.0.0.1 sources. Refused at startup in production.
    import_allow_local: bool = False
    # 32 random bytes, base64 (python -c "import secrets,base64;print(base64.b64encode(secrets.token_bytes(32)).decode())").
    # Encrypts access tokens for private imports and connected accounts. Empty = both switched off.
    import_secret_key: str = ""

    # "Connect GitHub" (read-only GitHub App, not the sign-in OAuth app). Callback URL: APP_URL/connect/github/callback
    github_app_client_id: str = ""
    github_app_client_secret: str = ""
    # The app's URL name, github.com/apps/<slug>: members choose its repositories there
    github_app_slug: str = ""
    # "Connect GitLab" for gitlab.com (scopes read_api read_repository). Callback URL: APP_URL/connect/gitlab/callback
    gitlab_client_id: str = ""
    gitlab_client_secret: str = ""
    # Self-hosted GitLab servers members can connect, comma-separated "host=client_id:client_secret".
    # These hosts are allowed for imports too (like IMPORT_EXTRA_HOSTS).
    gitlab_self_hosted: str = ""

    # Sync job. HF_USERNAME is the default account(s) to import from (comma-separated
    # users/orgs) until an Owner saves sync settings in the admin panel.
    hf_username: str = ""
    # Optional tokens: private items / higher rate limits. Never sent to the browser.
    hf_token: str = ""
    github_token: str = ""
    sync_timeout_seconds: float = 20.0

    # Comma-separated list of origins allowed to call the API from a browser
    cors_origins: str = "http://localhost:3000"

    @property
    def is_production(self) -> bool:
        return self.env.lower() in {"production", "prod"}



@lru_cache
def get_settings() -> Settings:
    return Settings()
