# Gradient Garage

An open-source hub for ML models, fine-tunes, datasets, demos and libraries, with hosted git repositories and an admin panel.

## Features

- **Public site**: Checkpoints (models and fine-tunes), Playground (demos), Corpus (datasets) and Toolkit (libraries), plus a fine-tune lineage view and a benchmark leaderboard.
- **Checkpoint pages** at `/checkpoints/<owner>/<name>`: training reports, evals with reproducible commands, hardware and memory estimates, and live "Try it" inference through Hugging Face.
- **Compare**: `/compare?m=<id>&m=<id>` shows up to four checkpoints side by side.
- **Admin panel** at `/admin`: content editing with revisions, ordering, tags and labels, media library, CSV import and export, landing page and site settings, team roles, and an activity log.
- **Hugging Face sync**: imports models from one or more Hugging Face accounts and refreshes their stats.
- **Git repositories**: members create repos or import them from GitHub, GitLab or Hugging Face. They can clone and push over HTTP, browse files and commits, and edit or upload files in the browser.
- **Accounts**: email and password sign-up with email confirmation, optional GitHub and Google sign-in, profiles at `/<username>`, and access tokens for git.

## Tech stack

| Part | Stack |
|---|---|
| `web/` | Next.js 16, React 19, Tailwind CSS 4, TypeScript |
| `api/` | FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, Python 3.10+ |
| `deploy/` | Caddy (automatic HTTPS) |

## Project structure

```
.
├── api/                      FastAPI backend
│   ├── app/                  routers, services, models, schemas
│   ├── alembic/              database migrations
│   ├── scripts/              seed, create_owner, sync
│   ├── seed/                 sample content (JSON)
│   └── tests/                pytest suite
├── web/                      Next.js site and admin panel (see web/README.md)
├── deploy/Caddyfile          reverse proxy for production
├── docs/deploy.md            production deployment guide
├── docker-compose.yml        local Postgres
└── docker-compose.prod.yml   production stack: db, api, web, caddy
```

## Requirements

- Python 3.10+
- Node.js 20+
- Docker with Docker Compose v2 (for Postgres)
- `git` on the machine that runs the API (needed for hosted repositories)

## Run locally

**1. Database**

```bash
docker compose up -d db        # Postgres on 127.0.0.1:5433 (also creates the gg_test database)
```

**2. API**

```bash
cd api
python3 -m venv .venv
.venv/bin/pip install -e '.[dev]'
cp .env.example .env                                        # set INTERNAL_API_SECRET
.venv/bin/alembic upgrade head
.venv/bin/python -m scripts.seed                            # optional: load the sample content
.venv/bin/python -m scripts.create_owner you@example.com    # prints your owner sign-up link
.venv/bin/uvicorn app.main:app --reload                     # http://localhost:8000/docs
```

**3. Website**

```bash
cd web
npm install
cp .env.example .env.local     # set API_URL and the same INTERNAL_API_SECRET as api/.env
npm run dev                    # site: http://localhost:3000   admin: http://localhost:3000/admin
```

Open the link printed by `create_owner`, set a password, and sign in at `/login`.

## Configuration

The API reads `api/.env` and the website reads `web/.env.local`. Both example files explain every option. These are the main ones:

| Variable | File | Purpose |
|---|---|---|
| `DATABASE_URL` | api | Postgres connection string |
| `INTERNAL_API_SECRET` | both | Shared secret between the website and the API. Must match in both files |
| `APP_URL` | both | Public URL of the website, used for email links and OAuth callbacks |
| `API_URL` | web | URL of the API. Without it, the site serves the static data in `web/src/data/` |
| `SMTP_*`, `EMAIL_FROM` | api | Outgoing email. Leave `SMTP_HOST` empty to write emails to `api/outbox/` instead |
| `ALLOW_SIGNUP` | api | Turns public sign-up at `/signup` on or off |
| `HF_USERNAME`, `HF_TOKEN`, `GITHUB_TOKEN` | api | Default sync accounts and optional tokens |
| `HF_TOKEN` | web | Turns on "Try it" inference on checkpoint pages |
| `GITHUB_CLIENT_*`, `GOOGLE_CLIENT_*` | web | Optional GitHub and Google sign-in. Leave empty to hide the buttons |
| `REPOS_DIR`, `REPO_MAX_*` | api | Where git repositories are stored, and size limits |
| `IMPORT_*` | api | Limits for repo imports. `IMPORT_SECRET_KEY` is needed for private imports and connected accounts |
| `GITHUB_APP_*`, `GITLAB_*` | api | "Connect GitHub" and "Connect GitLab" for importing private repos |

## Usage

**Accounts and roles.** Anyone can sign up at `/signup` as a member. Team members (Owner, Editor, Viewer) join by invite from **Admin → Team**. Everyone signs in at `/login`.

**Hugging Face sync.** Set the accounts in **Admin → Hugging Face sync** (or `HF_USERNAME` in `api/.env`) and press **Sync now**. To run it daily from cron:

```
0 4 * * * cd /path/to/api && .venv/bin/python -m scripts.sync --quiet
```

**Repositories.** Create a repo at `/new`, or import one at `/new/import` (requires a confirmed email). Browse repos at `/explore`. To push, create an access token at `/account#tokens` and use it as the password:

```bash
git push http://localhost:3000/<user>/<repo>.git
```

Repositories are stored in `api/repos/`, or the folder set by `REPOS_DIR`.

## Tests

```bash
cd api && .venv/bin/pytest     # uses the gg_test database created by docker compose
```

## Notes

- `next build` prerenders the homepage from the API, so the API must be running during a build.
- After editing the sample data in `web/src/data/*.ts`, regenerate the seed files with `node web/scripts/export-seed.mjs`.

## Deployment

Production runs on a single server with Docker Compose: Postgres, the API, the website, and Caddy for HTTPS. See [docs/deploy.md](docs/deploy.md) for the steps.

```bash
cp .env.production.example .env.production   # fill in DOMAIN, POSTGRES_PASSWORD, INTERNAL_API_SECRET
C="docker compose -f docker-compose.prod.yml --env-file .env.production"

$C up -d --build db api                       # migrations run automatically on start
$C build web && $C up -d web caddy            # the web build reads the running API
$C exec api python -m scripts.create_owner you@example.com --site https://<DOMAIN>
```

## License

MIT
