"""Add finished training runs to the Lab from the .jsonl logs that clients/gg_live.py writes.

    python -m scripts.import_run path/to/run.jsonl [more.jsonl …]
"""

import argparse
import json
import re
import sys
from datetime import datetime
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.deps import get_or_create_system_user
from app.models import TrainingRun, User
from app.schemas.lab import NoteIn, PointIn, RunIn
from app.services import lab as svc


def import_run(db: Session, path: Path, actor: User) -> TrainingRun | None:
    """The run's address is the file name, so importing the same file twice does nothing."""
    slug = re.sub(r"[^a-z0-9]+", "-", path.stem.lower()).strip("-")[:100]
    if db.scalar(select(TrainingRun.id).where(TrainingRun.slug == slug)):
        return None
    events = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
    if not events or events[0].get("type") != "run":
        raise SystemExit(f"{path}: the first line must describe the run")

    head = {k: v for k, v in events[0].items() if k not in ("type", "startedAt")}
    run = svc.create_run(db, RunIn.model_validate(head), actor)
    run.slug = slug
    db.flush()
    drop = {"type"}
    points = [PointIn.model_validate({k: v for k, v in e.items() if k not in drop}) for e in events if e["type"] == "point"]
    for i in range(0, len(points), 500):
        svc.add_points(db, run, points[i : i + 500])
        db.flush()
    for e in events:
        if e["type"] == "note":
            svc.add_note(db, run, NoteIn(kind=e["kind"], text=e["text"], step=e.get("step")), at=datetime.fromisoformat(e["at"]))
    end = next((e for e in events if e["type"] == "finish"), None)
    svc.finish_run(db, run, score=end["score"] if end else None, status=end["status"] if end else "stopped", actor=actor)

    # Keep the times from the log, not the time of the import
    run.started_at = datetime.fromisoformat(events[0]["startedAt"])
    run.finished_at = datetime.fromisoformat(end["at"]) if end else (points[-1].at if points else run.started_at)
    run.last_seen_at = run.finished_at
    return run


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()
    with SessionLocal() as db:
        actor = get_or_create_system_user(db)
        for path in args.files:
            run = import_run(db, path, actor)
            print(f"{path.name}: {'added as /lab/live/' + run.slug if run else 'already there'}", file=sys.stderr)
        db.commit()


if __name__ == "__main__":
    main()
