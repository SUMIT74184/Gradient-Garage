# Gradient Garage — Repositories Plan

_Written 2026-12-07. Decisions come from the planning Q&A._

Goal: members host the source code of their models, datasets and projects on Gradient Garage, like GitHub / Hugging Face, and everyone can browse other people's public repos.

## 1. Decisions

| Topic | Decision |
|---|---|
| Getting code in | **Real Git** (`git clone` / `git push` over HTTPS with access tokens) **and** the browser (upload files/folders, create and edit files) |
| Visibility | **Public or private**, chosen per repo. Private: the owner, plus the admin team (moderation) |
| Catalog | **Separate**: repos live at `/<username>/<repo>` with an Explore page. The team can link a repo to a catalog item (Checkpoints, Corpus, Playground, Toolkit), which then shows "Browse files" |
| Large files | **Later stage**: stage 1 caps each file (50 MB default). Stage 2 adds Git LFS on S3-compatible storage for model weights |
| Git server | Built into the FastAPI app: bare repos on disk, served with `git upload-pack` / `git receive-pack --stateless-rpc` (the same smart-HTTP protocol GitHub uses). No separate Gitea service |
| Running code | Never. Repos are stored and displayed; nothing in them is executed on the server |

## 2. Architecture

```
 git client ──HTTPS── web/ (Next.js)  /<user>/<repo>.git/*  ──proxy──┐
 browser    ──────── web/ pages: /explore, /new, /<user>, /<user>/<repo>/...
                                                                    ▼
                                    api/ (FastAPI) ── Postgres (repos, tokens, stars)
                                       └─ git CLI ── REPOS_DIR/<repo uuid>.git (bare repos)
```

- The clone URL is the website's own (`https://site/<user>/<repo>.git`); the website streams git traffic to the API, so dev and production work the same way.
- Repos are stored by UUID, so renaming a repo or user never moves files.
- Browsing (tree, file, history, diff, README, ZIP) uses the git CLI read-only (`ls-tree`, `cat-file`, `log`, `diff-tree`, `archive`).
- Browser commits use plumbing on a temporary index (`hash-object`, `update-index`, `write-tree`, `commit-tree`, `update-ref` with the old value), so two edits at once can't overwrite each other.

## 3. Data model

- `users.username`: unique, lowercase `a-z 0-9 -`, 1–39 chars; reserved names (admin, explore, new, login, …) refused. Chosen once on `/account` or before the first repo
- `repositories`: id, owner_id, name (case kept, unique per owner ignoring case), kind (model | dataset | code), description, visibility (public | private), default_branch, size_bytes, stars_count, pushed_at, content_item_id (catalog link, set by the team), created/updated
- `repo_stars`: user_id + repo_id
- `access_tokens`: user_id, name, token_hash (SHA-256 only), prefix (for display), scope (read | write), last_used_at, expires_at

## 4. API (`/api/v1`)

- `GET /repos?q&kind&sort&owner&page` — public repos (Explore); `sort` = updated | stars | new | name
- `POST /repos` · `GET|PATCH|DELETE /repos/{owner}/{name}` (rename, description, kind, visibility, default branch)
- `GET /repos/{owner}/{name}/refs` · `/tree?spec=` · `/blob?spec=` · `/raw?spec=` · `/commits?spec=&page=` · `/commit/{sha}` · `/archive/{ref}.zip`
- `POST /repos/{owner}/{name}/upload` (multipart, many files with paths) · `/files` (create/edit/delete one file) — each is one commit
- `PUT|DELETE /repos/{owner}/{name}/star`
- `GET /users/{username}` (profile + public repos) · `PUT /auth/me/username`
- `/auth/me/tokens` list / create / revoke
- Admin: `PUT /admin/content/{id}/repo` link a repo to a catalog item
- Git smart HTTP (outside `/api/v1`): `GET /git/{owner}/{repo}.git/info/refs?service=` · `POST …/git-upload-pack` · `POST …/git-receive-pack`

`spec` is `<ref>/<path>` as it appears in URLs; the API finds the longest branch or tag name it starts with (so `feature/x/src/a.py` works), or a commit SHA.

## 5. Rules

| | Anonymous | Signed in | Repo owner | Team (viewer+) | Team owner |
|---|---|---|---|---|---|
| See / clone public repo | ✓ | ✓ | ✓ | ✓ | ✓ |
| See / clone private repo | | | ✓ | ✓ | ✓ |
| Push, upload, edit, settings | | | ✓ | | |
| Delete repo | | | ✓ | | ✓ (moderation) |
| Star | | ✓ | ✓ | ✓ | ✓ |

- Git auth: HTTP Basic, any username, password = access token (`gg_…`). Read tokens can clone private repos; write tokens can also push
- Push limits: files over `REPO_MAX_FILE_MB` (50) are refused by a server-side pre-receive hook with a clear message; whole push capped at `REPO_MAX_PUSH_MB` (500); only `refs/heads/*` and `refs/tags/*`
- Paths and refs from URLs are validated and always passed after `--`/`--end-of-options`; repo folders come from UUIDs, never from names
- README rendering: Markdown without raw HTML; relative images/links resolve inside the repo

## 6. Web (Next.js)

- `/explore` — search, kind filter, sort, cards with stars and last update
- `/new` — create repo (name, kind, description, visibility, optional README)
- `/<user>` — profile with public repos (all repos for the owner)
- `/<user>/<repo>` — header (kind, visibility, star, clone box, ZIP), file list, rendered README
- `/<user>/<repo>/tree/<ref>/<path>` · `/blob/<ref>/<path>` (highlighted code, raw, edit, delete) · `/commits/<ref>` · `/commit/<sha>` (diff) · `/upload/<ref>` · `/new/<ref>` · `/edit/<ref>/<path>` · `/settings`
- `/account` — username, access tokens
- Navbar: Explore + "New repository"

## 7. Stages

| # | Stage | Contents |
|---|---|---|
| **1** | **Repos + Git + browsing** | Everything in sections 3–6 |
| 2 | Large files | Git LFS batch API + S3/R2 storage, quota per user, "LFS" badge in file lists, weights download links in model drawer |
| 3 | Collaboration | Collaborators, forks, pull requests, discussions, HF mirror (import a repo's files from Hugging Face) |

## 8. Progress

**Stage 1 — done (2026-12-07)**
- API: `repositories`, `repo_stars`, `access_tokens`, `users.username` (one migration, up/down tested); REST endpoints in §4; git smart HTTP with a server-side pre-receive hook (file size, ref names); browser commits with conflict checks; commit emails are `<username>@users.noreply.<host>`
- 16 new tests (90 total), including real `git clone` / `git push` against a live server: anonymous clone, read-only token refused, oversized file refused by the hook, other users' tokens refused, private repos, branches/tags with slashes, first push of `master` becoming the default branch
- Web: `/explore`, `/new`, `/<user>/<repo>` (files + README with model-card chips), `tree`, `blob` (Shiki highlighting, images/media, Markdown preview), `raw`, `archive` (ZIP), `commits`, `commit/<sha>` (highlighted diff), `upload` (drag & drop files/folders, progress), `new`/`edit` file editor, `settings` (rename, kind, visibility, default branch, delete); account page "Git access" (tokens); navbar Explore; menu "New repository"; admin item page "Hosted repository" card; catalog drawer "Browse files"
- `git clone https://<site>/<user>/<repo>.git` goes through the website (Next route handlers stream to the API); in production Caddy sends git paths straight to the API
- Profiles (`/<user>`, `/people`) are built by a parallel session; see `web/src/lib/profile-types.ts` for the API fields it will read when added
- Deploy: API image installs `git`; repos live in the `repos` volume (`REPOS_DIR=/data/repos`)

Settings (`api/.env`): `REPOS_DIR` (default `repos`), `REPO_MAX_FILE_MB` (50), `REPO_MAX_PUSH_MB` (500), `REPO_MAX_PER_USER` (200).
