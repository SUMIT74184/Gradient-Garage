---
license: mit
library_name: gradient-garage
pipeline_tag: other
tags:
  - ml-hub
  - model-registry
  - fine-tuning
  - leaderboard
  - datasets
  - nextjs
  - fastapi
language:
  - en
datasets:
  - geonames
metrics:
  - perplexity
---

<sub>📦 Checkpoints / <code>gradient-garage</code> / <code>Gradient-Garage</code></sub>

<sub><b>CHECKPOINT · OPEN-SOURCE HUB</b></sub>

# Gradient Garage

`gradient-garage/hub` · Next.js 16 + FastAPI · MIT

![License: MIT](https://img.shields.io/badge/license-MIT-green)
![Python 3.10+](https://img.shields.io/badge/python-3.10%2B-blue)
![Node 20+](https://img.shields.io/badge/node-20%2B-339933)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black)
![FastAPI](https://img.shields.io/badge/FastAPI-SQLAlchemy%202-009688)
![Postgres 16](https://img.shields.io/badge/PostgreSQL-16-336791)

An open-source hub for ML models, fine-tunes, datasets, demos and libraries, with hosted git repositories and an admin panel.

**[Overview](#overview)** · **[Training](#training)** · **[Evals](#evals)** · **[Hardware](#hardware)** · [Ways to run it](#ways-to-run-it) · [Hyperparameters](#hyperparameters) · [Reproduce the run](#reproduce-the-run)

---

## Overview

### Model details

| Field | Value |
|---|---|
| **Name** | Gradient Garage |
| **Type** | Web hub for checkpoints, demos, datasets and libraries |
| **Architecture** | `web/` Next.js 16, React 19, Tailwind CSS 4, TypeScript |
| | `api/` FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, Python 3.10+ |
| | `deploy/` Caddy (automatic HTTPS) |
| **Inference** | Hugging Face ("Try it" on checkpoint pages) |
| **License** | MIT |
| **Repository** | [SUMIT74184/Gradient-Garage](https://github.com/SUMIT74184/Gradient-Garage) |

### Capabilities

| Section | Route | What it does |
|---|---|---|
| **Checkpoints** | `/checkpoints`, `/checkpoints/<owner>/<name>` | Models and fine-tunes: training reports, evals with reproducible commands, hardware and memory estimates, and live "Try it" inference through Hugging Face |
| **Playground** | `/playground` | Demos |
| **Corpus** | `/corpus` | Datasets |
| **Toolkit** | `/toolkit` | Libraries |
| **Lineage and leaderboard** | `/` | Fine-tune lineage view and benchmark leaderboard |
| **Compare** | `/compare?m=<id>&m=<id>` | Up to four checkpoints side by side |
| **The Lab** | `/lab` | Live training runs, a failure log, reproduced scores, a blind test of base against fine-tune, models that run in the browser, and an Indian-language speech comparison. See [Training](#training) |
| **Admin panel** | `/admin` | Content editing with revisions, ordering, tags and labels, media library, CSV import and export, landing page and site settings, team roles, and an activity log |
| **Hugging Face sync** | Admin | Imports models from one or more Hugging Face accounts and refreshes their stats |
| **Git repositories** | `/new`, `/explore` | Create repos or import them from GitHub, GitLab or Hugging Face. Clone and push over HTTP, browse files and commits, and edit or upload files in the browser |
| **Accounts** | `/signup`, `/<username>` | Email and password sign-up with email confirmation, optional GitHub and Google sign-in, profiles, and access tokens for git |

### Intended use

- **Primary use:** publishing and comparing ML checkpoints, with scores that anyone can reproduce from a published command.
- **Users:** ML practitioners who want one place for models, fine-tunes, datasets, demos and the git repos behind them.
- **Accounts and roles:** anyone can sign up at `/signup` as a member. Team members (Owner, Editor, Viewer) join by invite from **Admin → Team**. Everyone signs in at `/login`.

### Files and versions

```
.
├── api/                      FastAPI backend
│   ├── app/                  routers, services, models, schemas
│   ├── alembic/              database migrations
│   ├── scripts/              seed, seed_lab, import_run, create_owner, sync
│   ├── seed/                 sample content (JSON)
│   └── tests/                pytest suite
├── web/                      Next.js site and admin panel (see web/README.md)
├── clients/gg_live.py        streams a training run to the Lab (one file, no dependencies)
├── examples/placenames/      two tiny models trained in this repo: data, weights, script
├── deploy/Caddyfile          reverse proxy for production
├── docs/deploy.md            production deployment guide
├── docker-compose.yml        local Postgres
└── docker-compose.prod.yml   production stack: db, api, web, caddy
```

---

## Training

The Lab at `/lab` shows how each model was trained, including the runs that failed.

### Stream a training run

Copy `clients/gg_live.py` next to your training script, then set `GG_API_URL` (the API's address) and `GG_TOKEN` (an access token with write access from `/account#tokens`, on an Owner or Editor account).

```python
from gg_live import LiveRun

run = LiveRun.start("Whisper Small Hindi, run 3", metric="WER", unit="%", lower_is_better=True, total_steps=5000)
run.log(step, train_loss=0.42, eval_wer=31.0)
run.note("failed", "Learning rate 1e-3 diverged after 200 steps", step=200)
run.finish(score=18.2)
```

The run appears at `/lab/live` while it trains. Every event is also saved to a `.jsonl` file, so you can add a run later:

```bash
cd api && .venv/bin/python -m scripts.import_run path/to/run.jsonl
```

### Data mix

The example models in `examples/placenames/` are character-level models that learn how town names are spelled, then invent new ones. They train on GeoNames data (CC BY 4.0) on a laptop CPU.

| Split | File |
|---|---|
| World place names | `examples/placenames/data/world.txt` |
| India place names | `examples/placenames/data/india.txt` |

### What worked, what didn't

Real runs from `api/seed/lab/runs/`, loaded by `scripts.seed_lab`. Final score is perplexity (lower is better).

| Run | Metric | Final score |
|---|---|---|
| Place Names base | World perplexity | **10.184** |
| Place Names base, 3-letter context | World perplexity | 10.862 |
| Place Names base, learning rate 0.1 | World perplexity | 14.308 |
| Place Names India, from scratch | India perplexity | **7.713** |
| Place Names India, fine-tune | India perplexity | 7.806 |
| Place Names India, output layer only | India perplexity | 8.587 |
| Place Names India, learning rate 0.01 | India perplexity | 10.257 |
| Place Names India, from scratch, 20000 steps | India perplexity | 15.462 |

### Real and sample numbers

An entry with the `coming_soon` badge is still in training. Its scores and training report are labelled "Sample" and stay out of the leaderboard, the failure log and share cards. Once a model is trained, replace its numbers with measured ones and remove the badge.

---

## Evals

### Benchmark results

Measured on 2026-12-30. Perplexity, lower is better.

| Checkpoint | Params | Base model | World names perplexity | India names perplexity |
|---|---|---|---|---|
| `gradient-garage/placenames-base` | 31K | none | **10.184** | 13.984 |
| `gradient-garage/placenames-india` | 31K | `placenames-base` | 18.947 | **7.806** |

The fine-tune trades world-name quality for India-name quality: India perplexity drops from 13.984 to 7.806, and world perplexity rises from 10.184 to 18.947.

**The exact command that produced each score is published:**

```bash
cd examples/placenames && python run.py eval weights/placenames-base.npz
cd examples/placenames && python run.py eval weights/placenames-india.npz
```

### Test suite

```bash
cd api && .venv/bin/pytest     # uses the gg_test database created by docker compose
```

### Moderation and badges

- **Moderation.** In **Admin → The Lab**, accept or reject the scores people send in, add blind-test pairs, and stop or delete runs.
- **Badge for your README.** `/badge/<owner>/<model>` is an SVG for a model's README. It shows how many people reproduced its scores.

---

## Hardware

### Requirements

| Component | Version |
|---|---|
| Python | 3.10+ |
| Node.js | 20+ |
| Docker | with Docker Compose v2 (for Postgres) |
| `git` | on the machine that runs the API (needed for hosted repositories) |

The example models need only `numpy` and train on a CPU.

---

## Ways to run it

### Run it locally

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
.venv/bin/python -m scripts.seed_lab                        # optional: the real training runs and blind-test pairs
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

### Run it (inference)

Run an example model on a CPU:

```bash
python examples/placenames/run.py eval examples/placenames/weights/placenames-india.npz
```

### Hugging Face sync

Set the accounts in **Admin → Hugging Face sync** (or `HF_USERNAME` in `api/.env`) and press **Sync now**. To run it daily from cron:

```
0 4 * * * cd /path/to/api && .venv/bin/python -m scripts.sync --quiet
```

### Repositories

Create a repo at `/new`, or import one at `/new/import` (requires a confirmed email). Browse repos at `/explore`. To push, create an access token at `/account#tokens` and use it as the password:

```bash
git push http://localhost:3000/<user>/<repo>.git
```

Repositories are stored in `api/repos/`, or the folder set by `REPOS_DIR`.

---

## Hyperparameters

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

---

## Reproduce the run

### Deploy

To run on Vercel (website), Render (API) and Neon (database), see [deployment.md](deployment.md).

Or run production on a single server with Docker Compose: Postgres, the API, the website, and Caddy for HTTPS. See [docs/deploy.md](docs/deploy.md) for the steps.

```bash
cp .env.production.example .env.production   # fill in DOMAIN, POSTGRES_PASSWORD, INTERNAL_API_SECRET
C="docker compose -f docker-compose.prod.yml --env-file .env.production"

$C up -d --build db api                       # migrations run automatically on start
$C build web && $C up -d web caddy            # the web build reads the running API
$C exec api python -m scripts.create_owner you@example.com --site https://<DOMAIN>
```

---

## Limitations

- `next build` prerenders the homepage from the API, so the API must be running during a build.
- After editing the sample data in `web/src/data/*.ts`, regenerate the seed files with `node web/scripts/export-seed.mjs`.
- The example models are 31K-parameter demos. Their scores show how the Lab works, not production quality.

---

## Citation

```bibtex
@software{gradient_garage_2026,
  title  = {Gradient Garage: an open-source hub for ML checkpoints, datasets and demos},
  year   = {2026},
  url    = {https://github.com/SUMIT74184/Gradient-Garage},
  license = {MIT}
}
```

## License

MIT
