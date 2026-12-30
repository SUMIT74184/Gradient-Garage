# Deploying for free: Neon (database) + Render free (API) + Vercel (website)

```
browser ──► Vercel: Next.js site (web/) ──server-side──► Render free: FastAPI (api/) ──► Neon Postgres
                                                                                         (data + uploaded images)
```

Render's free plan has no persistent disk, sleeps after 15 minutes without traffic, and blocks outgoing SMTP. The API is set up for that in `render.yaml`:

| Free-plan limit | What the API does |
|---|---|
| No disk: files are lost on every restart, deploy or sleep | Images are stored in Neon (`MEDIA_STORAGE=database`). Git repositories are switched off (`REPOS_ENABLED=false`): creating or importing a repo returns "Repositories are turned off on this server" |
| SMTP ports blocked | Email goes through Resend's HTTPS API (`RESEND_API_KEY`) |
| Sleeps when idle; waking takes about a minute | An uptime pinger keeps it awake (step 4) |
| 512 MB RAM | One worker (`WEB_CONCURRENCY=1`) |

To get repositories back later: switch to Render's Starter plan, add a disk at `/data`, and set `REPOS_ENABLED=true` and `MEDIA_STORAGE=local`. Images already stored in Neon would need copying out to the disk first.

## 1. Neon

1. In your Neon project, open **Connect** and copy two strings for the same branch, database and role:
   - **pooled** (Connection pooling ON, host contains `-pooler`) → `DATABASE_URL`
   - **direct** (pooling OFF) → `DATABASE_URL_UNPOOLED`

   Paste them exactly as Neon shows them (`postgresql://…?sslmode=require&channel_binding=require`).
2. Note the region (for example `aws-us-east-2`) and set the nearest Render region in `render.yaml`.
3. The API creates the tables itself on its first start (`alembic upgrade head`). Optional, to move your local data (the Docker database on port 5433) into Neon first:
   ```bash
   pg_dump -Fc --no-owner --no-acl postgresql://gg:gg@127.0.0.1:5433/gg > gg.dump
   pg_restore --no-owner --no-acl -d '<direct string>' gg.dump
   ```
   Or load the sample content: `cd api && DATABASE_URL='<direct string>' .venv/bin/python -m scripts.seed` (after the first deploy, or after `alembic upgrade head` with the same variable). Run `scripts.seed_lab` the same way to add the Lab's training runs and blind-test pairs.

## 2. Resend (email)

The API won't start in production without email, because sign-up confirmation, password resets and invites depend on it.

1. Sign up at resend.com (the free tier is 3,000 emails a month) → **API Keys** → create a key → `RESEND_API_KEY`.
2. **Domains** → add a domain you own and add the DNS records it shows. Then `EMAIL_FROM` = `Gradient Garage <no-reply@yourdomain.com>`.
   Without a domain, `onboarding@resend.dev` can only send to your own Resend account address, which is enough for testing and for creating your owner account, but not for other people's sign-ups.

## 3. Render (API, free)

1. Push the repo to GitHub (or GitLab).
2. Render → **New → Blueprint** → pick the repo. It reads `render.yaml` and creates `gradient-garage-api` (Docker, `api/` folder, free plan, health check `/health`).
3. Fill in:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Neon pooled string |
   | `DATABASE_URL_UNPOOLED` | Neon direct string |
   | `INTERNAL_API_SECRET` | `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`. The same value goes on Vercel |
   | `APP_URL` | the website URL. Use a placeholder such as `https://gradient-garage.vercel.app` and correct it after step 5 |
   | `CORS_ORIGINS` | the same as `APP_URL` |
   | `RESEND_API_KEY`, `EMAIL_FROM` | from step 2 |
   | `HF_USERNAME`, `HF_TOKEN` | optional, for the Hugging Face sync |

4. Deploy. The log shows the migrations, then Uvicorn. Open `https://gradient-garage-api.onrender.com/health`; it should return `{"status":"ok"}`.

Create your owner account from your machine (the free plan has no Shell):
```bash
cd api && DATABASE_URL='<direct string>' APP_URL='https://<your site>' \
  .venv/bin/python -m scripts.create_owner you@example.com --site https://<your site>
```

## 4. Keep the API awake

Without traffic for 15 minutes the API sleeps, and the next page load waits about a minute and may time out on Vercel.

The website already wakes it: every visit sends `POST /api/wake` (`web/src/components/WakeApi.tsx`), which pings the API's `/health` in the background. Prerendered pages such as the homepage show at once while the API boots, so it is usually awake by the time the visitor clicks something that needs it. Pages that read the API on every request (signing in, `/admin`, search) still wait if they are the first thing opened.

To avoid even that wait, also create a free monitor at cron-job.org or UptimeRobot that requests `https://gradient-garage-api.onrender.com/health` every 10 minutes. One always-on service uses about 744 of the 750 free instance hours a month, so keep only this one free service running.

## 5. Vercel (website)

1. Vercel → **Add New → Project** → import the repo, set **Root Directory** to `web`; Next.js is detected.
2. Environment variables:

   | Variable | Value |
   |---|---|
   | `API_URL` | `https://gradient-garage-api.onrender.com` (no trailing slash) |
   | `INTERNAL_API_SECRET` | same as on Render |
   | `APP_URL` | the site URL, for example `https://gradient-garage.vercel.app` |
   | `HF_TOKEN` | optional: "Try it" on checkpoint pages |
   | `NEXT_PUBLIC_GITHUB_URL` | optional: the GitHub button link |
   | `GITHUB_CLIENT_ID/SECRET`, `GOOGLE_CLIENT_ID/SECRET` | optional sign-in; callbacks `<APP_URL>/auth/github/callback` and `/auth/google/callback` |

   Do not add the Neon integration here: the website never connects to the database.
3. Open the API's `/health` first so it's awake, then deploy (`next build` reads the homepage from the API).
4. Put the real site URL into `APP_URL` and `CORS_ORIGINS` on Render and `APP_URL` on Vercel, then redeploy both.

## 6. Check

- Sign up: the confirmation email arrives and its link opens the site.
- Sign in, edit in `/admin`, and upload an image under 4 MB that shows on the site.
- Redeploy the API, and the image is still there (it's in Neon).
- Admin → Hugging Face sync → **Sync now**.

## Notes and limits

- **Repositories are off.** The repo pages and "New" menus still appear on the site, but creating or importing a repo shows the error above.
- **Images in Neon** count against Neon's free storage (0.5 GB a project). Uploads are capped at 4 MB (`MAX_UPLOAD_MB=4`) because they pass through Vercel. Vercel caches served images for a year, so the database is rarely read for them.
- **Neon cold starts**: Neon's free compute sleeps after 5 minutes idle, and the pinger doesn't wake it (`/health` doesn't touch the database). The first request after a quiet spell is a little slower while Neon starts; the API reconnects by itself.
- **No scheduled sync**: use **Sync now** in the admin panel.
- **Backups**: Neon keeps restore history (point-in-time restore, length depends on plan), and that now covers images too.
- **Public API**: admin and member routes need a session, and the sign-in endpoint for GitHub and Google needs `INTERNAL_API_SECRET`.
