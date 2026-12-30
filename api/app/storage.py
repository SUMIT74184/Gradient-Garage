"""Where uploaded files live: local disk, or a Postgres table for hosts without a persistent disk
(MEDIA_STORAGE=database). Another backend (S3/R2) only needs the same four methods."""

import mimetypes
from pathlib import Path
from typing import Protocol

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert

from app.config import get_settings


class Storage(Protocol):
    def save(self, key: str, data: bytes) -> None: ...
    def read(self, key: str) -> bytes | None: ...
    def delete(self, key: str) -> None: ...
    def url(self, key: str) -> str: ...


def media_type(key: str) -> str:
    return mimetypes.guess_type(key)[0] or "application/octet-stream"


def _url(key: str) -> str:
    # Relative on purpose: the website proxies /media/* to the API, so images are same-origin
    return f"/media/{key}"


class LocalStorage:
    def __init__(self, root: str | Path):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, key: str) -> Path:
        path = (self.root / key).resolve()
        if self.root not in path.parents:
            raise ValueError("invalid storage key")
        return path

    def save(self, key: str, data: bytes) -> None:
        self._path(key).write_bytes(data)

    def read(self, key: str) -> bytes | None:
        try:
            path = self._path(key)
        except ValueError:
            return None
        return path.read_bytes() if path.is_file() else None

    def delete(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)

    def url(self, key: str) -> str:
        return _url(key)


class DatabaseStorage:
    """Keeps the bytes in the media_blobs table. Each call uses its own short transaction, like a
    file write would; the website caches served images for a year, so reads stay rare."""

    def save(self, key: str, data: bytes) -> None:
        from app.db import SessionLocal
        from app.models import MediaBlob

        with SessionLocal() as db:
            db.execute(insert(MediaBlob).values(key=key, data=data).on_conflict_do_update(index_elements=["key"], set_={"data": data}))
            db.commit()

    def read(self, key: str) -> bytes | None:
        from app.db import SessionLocal
        from app.models import MediaBlob

        with SessionLocal() as db:
            return db.scalar(select(MediaBlob.data).where(MediaBlob.key == key))

    def delete(self, key: str) -> None:
        from app.db import SessionLocal
        from app.models import MediaBlob

        with SessionLocal() as db:
            db.execute(delete(MediaBlob).where(MediaBlob.key == key))
            db.commit()

    def url(self, key: str) -> str:
        return _url(key)


_storage: Storage | None = None


def get_storage() -> Storage:
    global _storage
    if _storage is None:
        s = get_settings()
        if s.media_storage == "database":
            _storage = DatabaseStorage()
        elif s.media_storage == "local":
            _storage = LocalStorage(s.media_dir)
        else:
            raise RuntimeError(f"MEDIA_STORAGE must be 'local' or 'database', not {s.media_storage!r}")
    return _storage
