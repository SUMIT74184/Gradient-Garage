# Gradient Garage — Import from GitHub / GitLab Plan

_Written 2026-12-08. Builds on `docs/repos-plan.md` (Stage 1 done). Status: **plan, nothing built yet**._

Goal: a member brings an existing repository into Gradient Garage without using the command line, either by pasting its URL (option 1) or by picking it from their connected GitHub / GitLab account (option 2). The result is an ordinary hosted repo at `/<user>/<repo>`.

Out of scope here: keeping a repo in sync (mirroring), importing issues / pull requests / wikis, Git LFS content (Stage 2 of the repos plan).

---

## 1. Decisions (confirmed 2026-12-08)

| Topic | Proposal |
|---|---|
| Sources | **github.com, gitlab.com, huggingface.co** out of the box. **Self-hosted GitLab / Gitea: yes**, once an Owner adds the host (`IMPORT_EXTRA_HOSTS`, later the admin panel) |
| What is copied | Branches (`refs/heads/*`) and tags (`refs/tags/*`) with full history. Nothing else: no `refs/pull/*`, `refs/merge-requests/*`, notes, issues, wikis, releases |
| How | Server-side `git fetch` into a **new, empty bare repo in a temporary folder**. It is moved into place only when every check passes. Never `clone --mirror`, never a checkout, never submodules |
| When | A **background job**. The page shows its progress and opens the repo when it's done. One running import per member |
| Private sources | Option 1: the member pastes a read-only access token. Option 2: the connected account's token. Tokens are **encrypted at rest and deleted when the job ends** |
| Option 2 provider apps | **Read-only first.** GitHub: a GitHub App with read-only `Contents` + `Metadata` on the repos the member picks (not an OAuth App with the `repo` scope, which grants write access to every private repo). GitLab: `read_api` + `read_repository`. **Write permission comes in a later version** (needed only for mirroring / pushing back) |
| Connecting vs signing in | Separate. "Connect GitHub" never signs anyone in and never links to `oauth_accounts`. Sign-in keeps its current small scopes |
| Files over 50 MB in history | **Refuse the import** and list the files (same rule as `git push`), with a hint to use LFS later |
| LFS repos | Allowed. Pointer files are imported as they are; the result page says "N large files are stored in LFS and were not copied" |
| Visibility | Defaults to the source's visibility. Making an imported **private** source **public** needs an extra confirmation |
| Who can import | **Verified members only**: the account's email is confirmed (`email_verified_at` set). Invited team members and GitHub/Google sign-ins are verified already |
| Rights | Checkbox "I have the right to publish this code here" for public imports. The repo shows **"Imported from …"** with a link to the source |
| Metadata | Name, description, default branch, kind guess (HF model/dataset → `model`/`dataset`, everything else → `code`). Topics are shown on the preview only; there's nowhere to store them yet |

---

## 2. How it works

```
 browser ── /new/import (URL or picker) ──► web (Next.js server action)
                                              │  internal secret + session
                                              ▼
                     api  POST /api/v1/imports ──► repo_imports row (queued, token encrypted)
                                              │
              import worker (thread in the API, claims jobs with FOR UPDATE SKIP LOCKED)
                │ 1. preflight: canonical URL, provider API metadata, size, default branch
                │ 2. git init --bare  REPOS_DIR/.imports/<job>.git
                │ 3. git fetch  (https only, fixed refspecs, watchdog on size/time)
                │ 4. checks: fsck, refs, file sizes, LFS, default branch
                │ 5. INSERT repositories row, rename folder → REPOS_DIR/<repo id>.git (atomic)
                │ 6. wipe token, mark job done, audit "repo.import"
                ▼
 browser polls GET /api/v1/imports/{id} every 2 s ──► redirect to /<user>/<repo>
```

Why the repo row is created only at the end: Explore, cloning, uploads and the file browser never see a half-imported repo, and none of the existing queries need an "importing" filter. The chosen name is checked when the job is created and again at step 5. If it was taken meanwhile, the job fails with a clear message and nothing is left behind.

Why a worker thread and not FastAPI `BackgroundTasks`: jobs survive in the database, so a restart can't lose them silently. On startup, jobs left `running` are marked failed ("server restarted") and their temp folders are deleted. `SKIP LOCKED` keeps it correct with several API processes.

---

## 3. Data model (one migration)

**`repo_imports`**: one row per import attempt
- `id` uuid, `user_id` (FK users, cascade), `repo_id` (FK repositories, set null; filled on success)
- `provider` enum `github | gitlab | huggingface | git`, `source_url` (canonical, **never with credentials**), `source_name` (`owner/repo`)
- `target_name`, `kind`, `visibility`, `description`
- `status` enum `queued | running | done | failed | canceled`, `phase` (`preflight | fetching | checking | finishing`), `bytes_received`, `error` (scrubbed, ≤ 2 000 chars), `warnings` jsonb (LFS, skipped refs…)
- `token_enc` bytea, nullable: **set to NULL as soon as the job leaves `running`**
- `created_at`, `started_at`, `finished_at`

**`provider_connections`**: option 2
- `id`, `user_id` (FK, cascade), `provider` (`github | gitlab`), unique (`user_id`, `provider`)
- `provider_user_id`, `login`, `scopes`
- `access_token_enc`, `refresh_token_enc`, `expires_at`, `created_at`, `last_used_at`

**`repositories`**: add `source_url` (nullable) and `imported_at`, for the "Imported from" line.

Encryption: AES-GCM via the `cryptography` package (new dependency) with key `IMPORT_SECRET_KEY` (32 random bytes, base64). Without the key, private imports and connections are switched off; public imports still work.

---

## 4. API (`/api/v1`)

| Endpoint | Who | What |
|---|---|---|
| `POST /imports/preview` `{url, token?}` | signed in | Validates the URL and asks the provider API: name, description, private?, size, default branch, LFS hint. Nothing is cloned |
| `POST /imports` `{url \| connection+full_name, name, kind, visibility, description, token?, confirm_rights}` | signed in, has username | Creates the job (queued). Same name / limit checks as `POST /repos` |
| `GET /imports` · `GET /imports/{id}` | job owner | Status, phase, MB received, error, warnings. Other users get 404 |
| `POST /imports/{id}/cancel` | job owner | Kills the git process, deletes the temp folder |
| `GET /connections` · `DELETE /connections/{provider}` | signed in | List / disconnect (also revokes the grant at the provider) |
| `GET /connections/{provider}/repos?q&page` | signed in | The member's repos at the provider (name, private, size, updated) |
| `POST /internal/connections` | website only (internal secret) | The website hands over the token after the OAuth callback |

The token is never returned by any endpoint, never written to the audit log, and responses carrying job data are `Cache-Control: no-store`.

---

## 5. Web (Next.js)

- `/new`: tabs **Create** | **Import**
- `/new/import`: URL box → preview card (name, size, private badge, LFS warning) → name / kind / visibility / description → "Import". Token field (`type=password`, `autocomplete=off`) appears only for private sources, with a "how to create a read-only token" link per provider
- `/new/import/<jobId>`: progress (phase, MB, elapsed), Cancel, error with next step; redirects to the repo when done
- Picker (option 2): "Import from GitHub / GitLab" lists the connected account's repos with search; picking one fills the same form
- `/connect/[provider]` + `/connect/[provider]/callback`: separate from `/auth/*` (own cookie, path `/connect`, 10-minute life, state + PKCE, bound to the signed-in user)
- `/account`: "Connected accounts" card (Connect / Disconnect, connected login, scopes)
- Repo page: "Imported from github.com/owner/repo" under the description

---

## 6. Security: threats and what stops each one

### 6.1 SSRF: making our server fetch internal URLs
The server fetches a URL the member chose. In production the API container shares a network with `db:5432`, `web:3000` and itself on `api:8000`, and a cloud host may expose `169.254.169.254`.

- **Host allowlist**: `github.com`, `gitlab.com`, `huggingface.co`, plus hosts an Owner adds (`IMPORT_EXTRA_HOSTS`). Anything else is refused before any network call
- **We build the URL ourselves** from the parsed parts (`https://<host>/<owner>/<repo>.git`). The member's string is never passed to git. Refused: non-`https` schemes, ports other than 443, userinfo (`https://x@evil`), `..`, `%`-encoding, control characters, non-ASCII hostnames (lookalike domains). Query strings and fragments are dropped
- **No redirects**: `http.followRedirects=false`. Renamed repos are resolved through the provider API first, which returns the canonical name
- **Extra hosts only**: resolve DNS ourselves, refuse private, loopback, link-local, CGNAT, multicast and reserved ranges (IPv4 and IPv6), then pin that address with `http.curloptResolve` so a second lookup can't switch to an internal IP (DNS rebinding). Needs git ≥ 2.37; with an older git, extra hosts stay off
- **Only https in git**: keep `protocol.allow=never` from `BASE_CONFIG` and add only `protocol.https.allow=always`. No `file://`, `ext::`, `ssh`, `git://` and no transport helpers
- The provider API calls (httpx) use the same allowlist, `follow_redirects=False`, timeouts, and a response size cap
- Proxy variables are not inherited (`_env()` already builds a clean environment). Keep it that way

### 6.2 Argument injection into git
- Fixed argv list, no shell, the URL placed after `--end-of-options`, fixed refspecs `+refs/heads/*:refs/heads/*` and `+refs/tags/*:refs/tags/*`. Our canonical URL can never start with `-`
- No `--upload-pack`, `-c` or other options derived from input. The branch name from the remote goes through `check_branch()`

### 6.3 Code running from repo content
A malicious repo can't run anything during the import:
- The fetch goes into a **bare** repo: no checkout, so filters, `.gitattributes` drivers, symlinks and submodules are never acted on. This is the path most recent git clone CVEs need (e.g. CVE-2024-32002, CVE-2025-48384, which need a checkout and/or submodules)
- `core.hooksPath=/dev/null`, no system/global config (already in `BASE_CONFIG` / `_env()`); no `--recurse-submodules`
- `fetch.fsckObjects=true` + `transfer.fsckObjects=true` reject malformed objects and bad `.gitmodules` / path tricks
- **Keep git patched.** The dev machine has git **2.34.1**, which is old and has published CVEs; production uses Debian's git from `python:3.12-slim`. The plan adds a startup log line with the git version, a minimum version check for imports, and a note in `docs/deploy.md` to rebuild the image regularly
- Imported files are only displayed, never executed. Raw files already go out with `nosniff` + a sandboxing CSP, and READMEs render without raw HTML

### 6.4 Resource exhaustion (DoS)
Huge repos, compression bombs and slow servers that drip bytes:
- Preflight size from the provider API (GitHub `size`, GitLab `statistics.repository_size`, HF `usedStorage`). Over `IMPORT_MAX_MB` (default = `REPO_MAX_PUSH_MB`, 500) → refused before downloading
- **Watchdog** during the fetch: it checks the temp folder size every second and kills git above the cap (the provider's number can be wrong or missing)
- Hard timeout `IMPORT_TIMEOUT_MINUTES` (15) plus `http.lowSpeedLimit=1000` / `http.lowSpeedTime=60` for stalled transfers
- CPU: `pack.threads=2` / `index.threads=2` for `index-pack`; a cap on refs (`IMPORT_MAX_REFS`, 5 000)
- Concurrency: `IMPORT_CONCURRENCY` (2) jobs server-wide; **1 active per member**; `IMPORT_DAILY_LIMIT` (10) per member; counts toward `REPO_MAX_PER_USER`
- Free disk check before starting (refuse if less than 2× the expected size + 1 GB would remain)
- Temp folders under `REPOS_DIR/.imports/` are always removed on failure, cancel and startup

### 6.5 Leaking the member's token
- **Never in the URL** (it would land in repo config, error messages and `ps`). The token is sent as `http.extraHeader: Authorization: Basic …` through `GIT_CONFIG_COUNT` / `GIT_CONFIG_KEY_0` / `GIT_CONFIG_VALUE_0` **environment variables**, not `-c` on the command line, which every local user can read with `ps`
- GitHub: `x-access-token:<token>`; GitLab: `oauth2:<token>`; HF: `user:<token>`
- `git init` + `git fetch <url>` without `remote add`, so no URL or credential is written into the repo's `config`
- git's stderr is **scrubbed** before it's stored or shown: the token, its base64 form and any `Authorization` header are removed. `GIT_TRACE*` / `GIT_CURL_VERBOSE` are never set
- Encrypted at rest (AES-GCM), set to NULL when the job ends whatever the outcome, never logged, never sent to the browser after submission
- The token field posts to a server action → API. Neither side logs request bodies, and the preview call doesn't store it
- Docs recommend a **fine-grained, read-only, single-repo, short-expiry** token

### 6.6 OAuth / connected accounts (option 2)
- **Least privilege**: GitHub App with read-only `Contents` + `Metadata`, installed only on the repos the member chooses. Its user tokens expire after 8 h and refresh tokens after 6 months. An OAuth App with `repo` scope would give us *write* access to all their private repos, so that's the fallback only if a GitHub App is impossible
- GitLab: `read_api read_repository` only. Never `api` (full write)
- CSRF / login-CSRF: `state` + PKCE, cookie bound to the signed-in user's session id, checked in the callback; refuse if the member is not signed in
- Account mix-up: a connection is stored for the signed-in member only and can never sign anyone in
- Disconnect deletes the row **and** revokes the grant at the provider. Deleting the member cascades
- The token exchange happens on the website server and is handed to the API over the internal-secret channel. The browser never sees it

### 6.7 Authorization and privacy
- Imports only go into the signed-in member's own namespace (no importing "as" someone else, no team namespaces yet)
- Job rows are visible only to their owner (404 for everyone else, like private repos). The team sees imports in the activity log (source host + repo name, never tokens)
- A private source becomes private by default; switching to public asks "This code is private on GitHub. Make it public here?"
- `source_url` of a private import is shown only to people who can see the repo

### 6.8 Abuse and legal
- Copying other people's code, hosting malware, mass imports to fill disks
- Rights checkbox; "Imported from" attribution; licence file shown on the repo page (existing README/file browser); daily limits; the team can delete any repo (existing moderation)
- **Only verified members can import** (decision 1). Optional later: admin switch "imports need approval"

### 6.9 Integrity and races
- Name taken between job creation and finish → job fails cleanly, nothing half-created
- Member deleted mid-import → FK cascade removes the job; the worker sees the row gone, kills git, deletes the temp folder
- Server restart mid-import → recovered on startup (section 2)
- Final move is `os.rename` within `REPOS_DIR` (same filesystem, atomic); the DB row is committed only after the rename succeeds, and the folder is removed if the commit fails
- After the fetch: the default branch must exist (else the first branch alphabetically, else "empty repo" warning); `git.size_bytes()` + `pushed_at` set like after a push

### 6.10 Untrusted data from provider APIs
- Descriptions, names, topics are plain text, trimmed to our limits (description 2 000), rendered escaped by React. The repo name suggestion goes through `check_repo_name()`
- Responses size-capped, JSON parsed with strict schemas (pydantic), unexpected fields ignored

---

## 7. Settings (`api/.env`)

| Setting | Default | Meaning |
|---|---|---|
| `IMPORT_SECRET_KEY` | empty | AES-GCM key for tokens; empty = private imports and connections off |
| `IMPORT_MAX_MB` | 500 | Largest repo that can be imported |
| `IMPORT_TIMEOUT_MINUTES` | 15 | Hard stop per job |
| `IMPORT_CONCURRENCY` | 2 | Jobs running at once, server-wide |
| `IMPORT_DAILY_LIMIT` | 10 | Imports per member per day |
| `IMPORT_MAX_REFS` | 5000 | Branches + tags |
| `IMPORT_EXTRA_HOSTS` | empty | Extra allowed hosts (self-hosted GitLab/Gitea), comma-separated |
| `GITHUB_APP_ID`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_SLUG` | empty | Option 2, GitHub (website + API) |
| `GITLAB_CLIENT_ID`, `GITLAB_CLIENT_SECRET` | empty | Option 2, GitLab |

Tests only: `IMPORT_ALLOW_LOCAL=true` lets an import read from the test git server on `127.0.0.1` over http. Startup refuses it when `ENV=production`.

---

## 8. Tests (pytest, against a real local git server like the existing repo tests)

- Import a public repo (branches, tags, history, default branch = remote HEAD); repo appears only after success
- `refs/pull/*`-style refs on the source are not copied
- URL validation table: other hosts, `http://`, ports, userinfo, `file://`, `ext::`, `-u…`, IP literals, `localhost`, `169.254.169.254`, IDN lookalikes, `..`, query strings → all refused before any network call
- Redirect from the source is not followed
- Oversized repo → watchdog kills it, temp folder gone, job failed with a clear message
- File over 50 MB in old history → refused with the file name
- Corrupt object → refused by fsck
- Private source with token: token never in repo `config`, job `error`, job row after finish, audit log, or API output (search all of them for the token string)
- Wrong token → clear "access denied" error, still no token in the message
- One active import per member; daily limit; repo-count limit
- Name taken during import → failed, no leftovers
- Cancel; restart recovery (running job + temp folder → failed + cleaned)
- Other members get 404 on someone's job
- Connections: internal endpoint refuses without secret; disconnect deletes the row; tokens stored encrypted (raw column ≠ token)

---

## 9. Phases

| # | Phase | Contents |
|---|---|---|
| **A** | Import public repos by URL | Migration, URL validation + allowlist, worker, fetch + watchdog + checks, `/imports` endpoints, `/new/import` + progress page, "Imported from", tests |
| **B** | Private repos with a pasted token | `IMPORT_SECRET_KEY`, encrypted `token_enc`, env-based auth header, stderr scrubbing, token tests |
| **C** | Connect GitHub / GitLab + picker | `provider_connections`, `/connect/*` routes, repo list endpoint, picker UI, account card, revoke on disconnect |
| **D** | Polish | Hugging Face via the same path, admin list of recent imports, optional approval switch, extra hosts in admin panel |

## 10. Progress

**Phase A — done (2026-12-08)**
- API: `repo_imports` table + `repositories.source_url` / `imported_at` (migration `9f409fb9e223`, up/down tested); `app/services/importer.py` (address parsing + allowlist, DNS/IP check, locked-down git config, provider metadata, `ls-remote` preflight, fetch under a size/time/cancel watchdog, checks for refs / 50 MB files / LFS / submodules, atomic finish, recovery of interrupted jobs); `app/routers/imports.py` (`/imports/preview`, `/imports`, `/imports/{id}`, `/imports/{id}/cancel`); worker threads start with the app (`IMPORT_WORKER`), claims are serialised with a Postgres advisory lock so `IMPORT_CONCURRENCY` holds across processes
- Only verified members (confirmed email) with a username can preview or import
- 45 new tests (135 total): address table (accepted + 23 refused forms incl. userinfo, ports, `file://`, `ext::`, IP literals, docker service names, lookalike hosts), private-IP resolution, locked-down git config, token scrubbing, permissions, a full import against the live test git server (history equal, `refs/pull/*` not copied, no remote URL in config, audit entry, clone works), 50 MB rule, size cap, missing/private sources, name taken mid-import, one-at-a-time, daily and concurrency limits, cancel (queued and running), restart recovery
- Checked by hand against the real services: previews of GitHub, GitLab and Hugging Face repos, and a full import of `octocat/Hello-World` through the running dev server's worker (≈ 3 s)
- Web: `/new` has **Create | Import** tabs; `/new/import` (look up → preview card → name / kind / description / visibility / rights checkbox); `/new/import/<id>` (live steps, MB copied, cancel, errors with "Try again", warnings, then opens the repo); repo header shows **"Imported from …"**
- Settings added to `api/.env.example`

Notes
- Query strings and fragments in a pasted address are ignored (the URL git uses is rebuilt from owner/name), not refused
- This machine's git is 2.34.1: imports from github.com / gitlab.com / huggingface.co work, but `IMPORT_EXTRA_HOSTS` (self-hosted) stays refused until git ≥ 2.37, because DNS pinning (`http.curloptResolve`) needs it. Update git here, and rebuild the production image for Debian's patched git
- The worker logs a warning at startup when git is older than 2.39

**Phase B — done (2026-12-08): private repos with a pasted token**
- `IMPORT_SECRET_KEY` (32 bytes, base64; a malformed key stops startup). `app/services/secretbox.py`: AES-256-GCM, every ciphertext bound to its row (`job:<id>`, `conn:<user>:<host>`), so a copied ciphertext won't decrypt elsewhere
- `POST /imports/preview` and `POST /imports` take `token`; the job stores it encrypted in `token_enc` and clears it when the job ends, fails or is canceled. `repo_imports.auth` records `token` / `connection` (shown on the progress page, never the token)
- git gets the token as `http.<origin>/.extraHeader` through `GIT_CONFIG_COUNT/KEY/VALUE` environment variables: never in argv (`ps`), never in a URL, never in the repo's config, and only sent to that one server. Error text is scrubbed of the token and its Basic-auth forms
- Web: "Private repository?" on `/new/import` (password field, per-provider "create a read-only token" link), warning when a private source is made public

**Phase C — done (2026-12-08): connect GitHub / GitLab (read-only) + picker**
- `provider_connections` table (migration `494f0d1e2fd3`); `app/services/connections.py`, `app/routers/connections.py`: `GET /connections`, `POST /connections/{provider}/start`, `POST /connections/{provider}/finish`, `GET /connections/{provider}/repos`, `DELETE /connections/{provider}`
- **Change from §4/§6.6:** the code exchange happens on the API, not on the website, so the token never reaches the website at all and no internal-secret endpoint is needed. The `state` is HMAC-signed by the API and names the member, provider and server (10 minutes); the PKCE verifier is derived from it on the API; the website also keeps the state in a `/connect`-scoped cookie and checks it in the callback (ties the flow to the browser)
- GitHub: GitHub App user tokens (8 h) are refreshed automatically; refresh runs in its own transaction under a row lock (refresh tokens are single-use). A refused refresh returns 409 `code: "reconnect"` and the UI offers "Connect again". Disconnect revokes the grant (`DELETE /applications/{client_id}/grant`)
- GitLab: gitlab.com and self-hosted servers (`GITLAB_SELF_HOSTED=host=id:secret`, also allowed as import hosts), scopes `read_api read_repository`, repos with Reporter+ access. Disconnect calls `/oauth/revoke`
- Imports with `useConnection: true` copy a fresh access token into the job (encrypted, bound to the job)
- Web: `/connect/[provider]` + `/callback` routes; picker "Import from your account" on `/new/import` (search, show more, "choose which repositories we can read" link); **Connected accounts** card on `/account`
- Entry points: **+ menu** in the header (New repository / Import repository), Import item in the account menu, Import + New buttons on Explore and on your own profile's Repositories tab, "create or import" in empty states
- 15 new tests (150 total): secretbox binding/tamper/expiry, scrubbing, private import end to end with a token (token only in git's env, scoped header, gone from the row afterwards, not in config/audit), revoked token mid-queue, key off → 503, connect flow (PKCE verifier matches challenge, no token in responses, encrypted at rest, audit), foreign/tampered/wrong-provider state refused, not configured → 404, GitHub + GitLab repo lists, refresh + reconnect, disconnect revokes, import through a connected account, self-hosted GitLab parsing
- Checked by hand: bad token against real GitHub gives the friendly message; `/connect/github` redirects with S256 PKCE and sets the `/connect` cookie; a callback with a wrong state is refused; picker, account card and menus render

**Next: Phase D** (admin list of recent imports, optional approval switch, extra hosts in the admin panel).

---

## 11. Setting up "Connect GitHub / GitLab"

Both need `IMPORT_SECRET_KEY` in `api/.env`. Everything below goes in `api/.env` (the API does the OAuth exchange; the website needs nothing).

**GitHub** (a GitHub App, not the sign-in OAuth app): github.com → Settings → Developer settings → **GitHub Apps → New GitHub App**
- Homepage URL: your site. **Callback URL:** `<APP_URL>/connect/github/callback`. Leave "Expire user authorization tokens" **on**. Tick **"Request user authorization (OAuth) during installation"**: Connect then opens GitHub's install page, where the member picks repositories and authorizes in one step (like Vercel), and GitHub returns to the callback with a code
- **Setup URL:** leave empty (GitHub disables it when OAuth during installation is on; the callback is used instead)
- Webhook: **off** (untick Active)
- Permissions → Repository: **Contents: Read-only**, **Metadata: Read-only**. Nothing else (no account permissions)
- "Where can this app be installed?": **Any account**
- After creating: copy the **Client ID** → `GITHUB_APP_CLIENT_ID`, generate a **client secret** → `GITHUB_APP_CLIENT_SECRET`, and the app's URL name (github.com/apps/**<slug>**) → `GITHUB_APP_SLUG`. No private key is needed
- Members: Connect GitHub → GitHub's "Install & Authorize" page (pick repositories) → back on /new/import with the list. If GitHub returns without a code (already installed, or repositories changed later), the callback continues with a plain authorize (PKCE), which GitHub approves without another prompt. "Choose repositories" / "Missing a repository?" reopen the install page the same way

**GitLab.com:** gitlab.com → Edit profile → **Applications → Add new application**
- Redirect URI: `<APP_URL>/connect/gitlab/callback`; **Confidential: yes**; scopes: **read_api**, **read_repository** only
- Application ID → `GITLAB_CLIENT_ID`, Secret → `GITLAB_CLIENT_SECRET`

**Self-hosted GitLab:** the same application on that server, then `GITLAB_SELF_HOSTED=git.example.org=<id>:<secret>` (comma-separate several). Imports from self-hosted servers need git ≥ 2.37 on the API server (DNS pinning)

Restart the API after changing `.env`.
