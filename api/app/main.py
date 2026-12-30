import re
from contextlib import asynccontextmanager

from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from app import errors
from app.config import get_settings
from app.deps import require_role
from app.models import Role
from app.routers import admin_content, admin_media, admin_site, admin_taxonomy, admin_tools, admin_users, auth, connections, git_http, imports, lab, public, repos
from app.services import importer, secretbox
from app.storage import get_storage, media_type

settings = get_settings()
if settings.is_production and len(settings.internal_api_secret) < 32:
    raise RuntimeError("set INTERNAL_API_SECRET (32+ random characters) in production; the website uses it for GitHub/Google sign-in")
if settings.is_production and not (settings.smtp_host or settings.resend_api_key):
    # Without SMTP, emails (with verify/reset/invite links) would be written to the outbox folder
    # inside the container instead of being delivered
    raise RuntimeError("set SMTP_HOST or RESEND_API_KEY in production; sign-up confirmation, password resets and invites are sent by email")

if settings.is_production and settings.import_allow_local:
    raise RuntimeError("IMPORT_ALLOW_LOCAL is for tests only; it would let imports reach this server's own network")
secretbox.check_key()  # a malformed IMPORT_SECRET_KEY stops startup instead of silently switching private imports off


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.import_worker and settings.repos_enabled:
        importer.start_worker()
    yield
    importer.stop_worker()


app = FastAPI(title="Gradient Garage API", version="0.1.0", lifespan=lifespan)
errors.install(app)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



# When git talks to the API directly (GIT_URL on the website, e.g. on Render), accept the same short
# clone URLs the website and Caddy serve: /<owner>/<repo>[.git]/{info/refs,git-upload-pack,git-receive-pack}
_SHORT_GIT_PATH = re.compile(r"^/([a-z0-9-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?/(info/refs|git-upload-pack|git-receive-pack)$")


class ShortGitPaths:
    """Pure ASGI, so push bodies stream through untouched."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and (m := _SHORT_GIT_PATH.match(scope["path"])):
            owner, repo, endpoint = m.groups()
            path = f"/git/{owner}/{repo}.git/{endpoint}"
            scope = {**scope, "path": path, "raw_path": path.encode()}
        await self.app(scope, receive, send)


app.add_middleware(ShortGitPaths)


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    return response


v1 = APIRouter(prefix="/api/v1")
v1.include_router(public.router)
v1.include_router(auth.router)
v1.include_router(repos.router)
v1.include_router(repos.users_router)
v1.include_router(repos.me_router)
v1.include_router(imports.router)
v1.include_router(connections.router)
v1.include_router(lab.router)

# Every admin route needs a team member (Viewer or above); write routes also check the role.
# Public "member" accounts can't reach any of it.
admin = APIRouter(prefix="/admin", dependencies=[Depends(require_role(Role.viewer))])
admin.include_router(admin_tools.router)
admin.include_router(admin_content.router)
admin.include_router(repos.admin_router)
admin.include_router(admin_taxonomy.router)
admin.include_router(admin_media.router)
admin.include_router(admin_site.router)
admin.include_router(admin_users.router)
admin.include_router(lab.admin_router)
v1.include_router(admin)

app.include_router(v1)
# git clone / push (the website forwards /<owner>/<repo>.git/* here)
app.include_router(git_http.router)

# Uploaded images. The website proxies /media/* here so they're same-origin for the browser.
@app.get("/media/{key}", include_in_schema=False)
def media_file(key: str) -> Response:
    data = get_storage().read(key)
    if data is None:
        return Response("Not found", status_code=404, media_type="text/plain")
    # Keys are random and never reused, so the bytes never change
    return Response(data, media_type=media_type(key), headers={"Cache-Control": "public, max-age=31536000, immutable"})


@app.get("/health", tags=["meta"])
def health() -> dict[str, str]:
    return {"status": "ok"}
