"""Fill the Lab with the real place-names runs and blind-test pairs in seed/lab. Safe to run again: only adds what's missing.

    python -m scripts.seed_lab
"""

import json
from pathlib import Path

from sqlalchemy import select

from app.db import SessionLocal
from app.deps import get_or_create_system_user
from app.models import BlindPair
from app.schemas.lab import PairIn
from app.services import lab as svc
from scripts.import_run import import_run

LAB_DIR = Path(__file__).resolve().parent.parent / "seed" / "lab"


def main() -> None:
    with SessionLocal() as db:
        actor = get_or_create_system_user(db)
        runs = [import_run(db, path, actor) for path in sorted((LAB_DIR / "runs").glob("*.jsonl"))]
        have = set(db.execute(select(BlindPair.tuned_slug, BlindPair.prompt)).tuples())
        rows = [PairIn.model_validate(p) for p in json.loads((LAB_DIR / "blind_pairs.json").read_text(encoding="utf-8"))]
        new = [p for p in rows if (p.tuned_slug, p.prompt) not in have]
        if new:
            svc.add_pairs(db, new, actor)
        db.commit()
        print(f"added {sum(r is not None for r in runs)} runs and {len(new)} blind-test pairs")


if __name__ == "__main__":
    main()
