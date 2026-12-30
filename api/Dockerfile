FROM python:3.12-slim 

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app

# git serves the hosted repositories (clone/push, browsing, browser commits)
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml ./
COPY app ./app
RUN pip install .

COPY alembic.ini ./
COPY alembic ./alembic
COPY scripts ./scripts
COPY seed ./seed

COPY docker/entrypoint.sh /usr/local/bin/gg-entrypoint
RUN useradd --system --uid 10001 --user-group gg && mkdir -p /data/media /data/repos && chown gg:gg /data/media /data/repos
# Starts as root only to fix ownership of a mounted disk, then runs as gg (docker/entrypoint.sh)
ENV ENV=production MEDIA_DIR=/data/media REPOS_DIR=/data/repos
EXPOSE 8000

HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\", \"8000\")}/health')"

# Apply migrations, then serve on $PORT (default 8000)
CMD ["gg-entrypoint"]
