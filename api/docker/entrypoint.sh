#!/bin/sh
# Starts the API. Hosts such as Render and Railway mount their persistent disk owned by root, so
# when started as root this makes the data folders writable for the "gg" user and re-runs itself
# as gg. Then it applies migrations and serves on $PORT (Render sets it; 8000 elsewhere).
set -e

if [ "$(id -u)" = 0 ]; then
  mkdir -p "$MEDIA_DIR" "$REPOS_DIR"
  chown gg:gg "$MEDIA_DIR" "$REPOS_DIR"
  exec python -c 'import os, pwd, sys
p = pwd.getpwnam("gg")
os.setgroups([]); os.setgid(p.pw_gid); os.setuid(p.pw_uid)
os.environ["HOME"] = p.pw_dir
os.execvp(sys.argv[1], sys.argv[1:])' "$0" "$@"
fi

alembic upgrade head
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" \
  --proxy-headers --forwarded-allow-ips='*' --workers "${WEB_CONCURRENCY:-2}"
