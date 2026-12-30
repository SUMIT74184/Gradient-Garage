"""The Lab: live runs, guesses, the failure log, re-run scores and blind votes."""

import json
import uuid
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.db import SessionLocal
from app.main import app
from app.models import BlindPair, TokenScope, TrainingRun, User
from app.services import lab as svc
from app.services import repos as repos_svc
from app.services.auth import now
from tests.conftest import ADMIN, as_role, make_model, make_user

LAB = "/api/v1/lab"
SITE = {"X-Internal-Secret": "test-internal-secret"}
ANN, BOB = "visitor-ann-0000000000", "visitor-bob-0000000000"
RUN = {"title": "Whisper Hindi #3", "metricName": "WER", "metricUnit": "%", "lowerIsBetter": True, "totalSteps": 100}


def start(client, **over):
    r = client.post(f"{LAB}/runs", json={**RUN, **over})
    assert r.status_code == 201, r.text
    return r.json()["slug"]


def log(client, slug, *steps, **metrics):
    r = client.post(f"{LAB}/runs/{slug}/log", json={"points": [{"step": s, "metrics": metrics or {"train_loss": 1 / s}} for s in steps]})
    assert r.status_code == 200, r.text


def guess(client, slug, visitor, value, **headers):
    return client.post(f"{LAB}/runs/{slug}/guess", json={"visitor": visitor, "value": value}, headers={**SITE, **headers})


def publish(client, item):
    r = client.post(f"{ADMIN}/content/{item['id']}/publish", json={"version": item["version"]})
    assert r.status_code == 200, r.text
    return r.json()


def member(email, verified=True, username=None):
    uid, token = make_user(email=email, role="member")
    with SessionLocal() as db:
        u = db.get(User, uuid.UUID(uid))
        u.email_verified_at = now() if verified else None
        u.username = username
        db.commit()
    return TestClient(app, headers={"Authorization": f"Bearer {token}"})


# ---------- runs ----------


def test_run_streams_points_notes_and_a_final_score(client, anon):
    slug = start(client)
    log(client, slug, 1, 2)
    first = anon.get(f"{LAB}/runs/{slug}").json()
    assert [p["step"] for p in first["points"]] == [1, 2] and first["status"] == "live" and first["silent"] is False

    log(client, slug, 3)
    more = anon.get(f"{LAB}/runs/{slug}", params={"after": first["points"][-1]["id"]}).json()
    assert [p["step"] for p in more["points"]] == [3] and more["lastStep"] == 3

    client.post(f"{LAB}/runs/{slug}/notes", json={"kind": "failed", "text": "1e-3 diverged", "step": 3})
    done = client.post(f"{LAB}/runs/{slug}/finish", json={"score": 18.2}).json()
    assert done["status"] == "finished" and done["finalScore"] == 18.2
    assert client.post(f"{LAB}/runs/{slug}/log", json={"points": [{"step": 4, "metrics": {"a": 1}}]}).status_code == 409
    listed = anon.get(f"{LAB}/runs").json()
    assert listed[0]["slug"] == slug and listed[0]["spark"] == [[1, 1.0], [2, 0.5], [3, 1 / 3]]


def test_only_editors_with_write_tokens_can_publish_runs(client, anon):
    assert anon.post(f"{LAB}/runs", json=RUN).status_code == 401
    assert as_role("viewer").post(f"{LAB}/runs", json=RUN).status_code == 403
    assert as_role("member").post(f"{LAB}/runs", json=RUN).status_code == 403
    uid, _ = make_user(email="bot@example.com", role="editor")
    with SessionLocal() as db:
        user = db.get(User, uuid.UUID(uid))
        write, _ = repos_svc.create_token(db, user, name="train", scope=TokenScope.write, days=None)
        read, _ = repos_svc.create_token(db, user, name="read", scope=TokenScope.read, days=None)
        db.commit()
    bot = TestClient(app, headers={"Authorization": f"Bearer {write}"})
    slug = start(bot)
    assert TestClient(app, headers={"Authorization": f"Bearer {read}"}).post(f"{LAB}/runs", json=RUN).status_code == 403
    # Another team member can't write into this run
    assert client.post(f"{LAB}/runs/{slug}/log", json={"points": [{"step": 1, "metrics": {"a": 1}}]}).status_code == 403


def test_nan_and_empty_batches_are_refused(client):
    slug = start(client)
    for body in ('{"points":[{"step":1,"metrics":{"loss":NaN}}]}', '{"points":[]}', '{"points":[{"step":-1,"metrics":{"a":1}}]}'):
        r = client.post(f"{LAB}/runs/{slug}/log", content=body, headers={"Content-Type": "application/json"})
        assert r.status_code == 422, body


def test_long_runs_are_thinned_but_keep_evals_and_the_last_point(client, anon, monkeypatch):
    monkeypatch.setattr(svc, "CHART_POINTS", 20)
    slug = start(client, totalSteps=1000)
    log(client, slug, *range(1, 401))
    log(client, slug, 401, eval_wer=30.0)
    pts = anon.get(f"{LAB}/runs/{slug}").json()["points"]
    assert len(pts) < 30 and pts[0]["step"] == 1 and any(p["step"] == 400 for p in pts)
    assert [p["step"] for p in pts if "eval_wer" in p["metrics"]] == [401]


def test_silent_run_and_admin_stop(client, anon):
    slug = start(client)
    with SessionLocal() as db:
        db.query(TrainingRun).update({"last_seen_at": now() - timedelta(minutes=30)})
        db.commit()
    assert anon.get(f"{LAB}/runs/{slug}").json()["silent"] is True
    assert as_role("viewer").post(f"{ADMIN}/lab/runs/{slug}/stop").status_code == 403
    assert client.post(f"{ADMIN}/lab/runs/{slug}/stop").json()["status"] == "stopped"
    assert client.delete(f"{ADMIN}/lab/runs/{slug}").status_code == 204
    assert anon.get(f"{LAB}/runs/{slug}").status_code == 404


# ---------- guesses ----------


def test_guesses_stay_hidden_until_they_close_then_rank(client, anon):
    slug = start(client, scheduled=True)
    assert guess(anon, slug, ANN, 25).json() == {"count": 1, "mine": 25.0, "myRank": None, "median": None, "closest": []}
    assert guess(anon, slug, ANN, 20).json()["count"] == 1  # changing your mind replaces the guess
    ravi = member("ravi@example.com", username="ravi")
    assert guess(ravi, slug, BOB, 18).status_code == 200
    log(client, slug, 60)  # past half of the 100 steps
    assert guess(anon, slug, ANN, 18.2).status_code == 409
    assert anon.get(f"{LAB}/runs/{slug}").json()["guesses"]["median"] == 19.0
    client.post(f"{LAB}/runs/{slug}/finish", json={"score": 18.2})
    g = anon.get(f"{LAB}/runs/{slug}", headers={**SITE, "X-Visitor": ANN}).json()["guesses"]
    assert g["myRank"] == 2 and g["closest"][0] == {"name": "ravi", "value": 18.0, "mine": False} and g["closest"][1]["name"] is None


def test_guesses_and_votes_only_come_through_the_website(client, anon, monkeypatch):
    slug = start(client)
    # In production only the website may send these; local setups often have no matching secret
    assert anon.get(f"{LAB}/blind/next", headers={"X-Visitor": ANN}).status_code == 200
    monkeypatch.setattr(get_settings(), "env", "production")
    assert anon.post(f"{LAB}/runs/{slug}/guess", json={"visitor": ANN, "value": 1}).status_code == 403
    assert anon.get(f"{LAB}/blind/next").status_code == 403
    assert anon.get(f"{LAB}/runs/{slug}", headers={"X-Visitor": ANN}).json()["guesses"]["mine"] is None


# ---------- failure log ----------

REPORT = {"trainedAt": "2026-09-28", "findings": [{"result": "failed", "text": "beta 0.5 over-optimised"}, {"result": "worked", "text": "packing helped"}]}


def test_failure_log_skips_coming_soon_models(client, anon):
    publish(client, make_model(client, training=REPORT))
    publish(client, make_model(client, slug="acme/sample", name="Sample", badges=["coming_soon"], training={"findings": [{"result": "failed", "text": "invented"}]}))
    slug = start(client, modelSlug="acme/nova")
    client.post(f"{LAB}/runs/{slug}/notes", json={"kind": "failed", "text": "Warmup of 10 steps diverged"})

    body = anon.get(f"{LAB}/findings").json()
    assert {f["text"] for f in body["items"]} == {"beta 0.5 over-optimised", "Warmup of 10 steps diverged"}
    assert body["counts"] == {"failed": 2, "worked": 1, "note": 0} and body["models"] == [{"slug": "acme/nova", "name": "Nova"}]
    assert [f["text"] for f in anon.get(f"{LAB}/findings", params={"q": "warmup diverged"}).json()["items"]] == ["Warmup of 10 steps diverged"]
    assert anon.get(f"{LAB}/findings", params={"result": "worked"}).json()["total"] == 1
    assert anon.get(f"{LAB}/findings", params={"model": "acme/other"}).json()["total"] == 0


# ---------- re-run scores ----------


def test_reruns_need_review_and_count_only_independent_matches(client, anon):
    item = publish(client, make_model(client))  # MMLU 40.1
    body = {"model": "acme/nova", "benchmark": "MMLU", "score": 40.5, "hardware": "T4"}
    ids = []
    for who, score in (("a@example.com", 40.5), ("b@example.com", 39.9), ("c@example.com", 30.0)):
        r = member(who, username=who[0] + "lice").post(f"{LAB}/reproductions", json={**body, "score": score})
        assert r.status_code == 201 and r.json()["status"] == "pending", r.text
        ids.append(r.json()["id"])
    with SessionLocal() as db:
        db.query(User).update({"email_verified_at": now()})
        db.commit()
    # The team re-running its own score is listed, but isn't counted as an independent check
    ids.append(client.post(f"{LAB}/reproductions", json={**body, "score": 40.1}).json()["id"])
    assert anon.get(f"{LAB}/reproductions").json()["summary"] == {}
    for rid in ids:
        assert client.post(f"{ADMIN}/lab/reproductions/{rid}/review", json={"status": "accepted"}).status_code == 200
    out = anon.get(f"{LAB}/reproductions", params={"model": "ACME/nova"}).json()
    # 40.5 and 39.9 are within 2%; 30.0 is shown but doesn't match
    assert out["summary"]["acme/nova"]["MMLU"] == {"reruns": 3, "matching": 2, "maxDifference": 0.4}
    assert len(out["items"]) == 4 and [i["byTeam"] for i in out["items"]].count(True) == 1
    assert [i["matches"] for i in out["items"]].count(False) == 1

    # A new published score starts the count again
    client.patch(f"{ADMIN}/content/{item['id']}", json={"version": item["version"], "benchmarks": [{"name": "MMLU", "score": 44.0, "unit": "%"}]})
    assert anon.get(f"{LAB}/reproductions").json()["summary"] == {}


def test_rerun_rules(client, anon):
    publish(client, make_model(client))
    publish(client, make_model(client, slug="acme/soon", name="Soon", badges=["coming_soon"]))
    body = {"model": "acme/nova", "benchmark": "MMLU", "score": 40}
    assert anon.post(f"{LAB}/reproductions", json=body).status_code == 401
    assert member("new@example.com", verified=False).post(f"{LAB}/reproductions", json=body).status_code == 403
    m = member("ok@example.com")
    assert m.post(f"{LAB}/reproductions", json={**body, "model": "acme/soon"}).status_code == 404
    assert m.post(f"{LAB}/reproductions", json={**body, "benchmark": "Nope"}).status_code == 422
    assert m.post(f"{LAB}/reproductions", json={**body, "outputsUrl": "javascript:alert(1)"}).status_code == 422
    first = m.post(f"{LAB}/reproductions", json=body).json()
    client.post(f"{ADMIN}/lab/reproductions/{first['id']}/review", json={"status": "accepted"})
    again = m.post(f"{LAB}/reproductions", json={**body, "score": 41}).json()
    assert again["id"] == first["id"] and again["status"] == "pending"  # an edited result is reviewed again
    assert m.get(f"{ADMIN}/lab/reproductions").status_code == 403


# ---------- blind test ----------

PAIR = {"baseSlug": "acme/base", "tunedSlug": "acme/tuned", "question": "Which is better?", "baseOutput": "BASE", "tunedOutput": "TUNED"}


def test_blind_vote_maps_sides_and_hides_early_results(client, anon):
    assert client.post(f"{ADMIN}/lab/pairs", json={"pairs": [{**PAIR, "prompt": "p1"}, {**PAIR, "prompt": "p2"}]}).json() == {"added": 2}
    h = {**SITE, "X-Visitor": ANN}
    nxt = anon.get(f"{LAB}/blind/next", headers=h).json()
    pair = nxt["pair"]
    assert nxt["total"] == 2 and "tuned" not in json.dumps(pair).lower().replace('"tuned"', "") and {pair["left"], pair["right"]} == {"BASE", "TUNED"}
    side = "left" if pair["left"] == "TUNED" else "right"
    out = anon.post(f"{LAB}/blind/{pair['id']}/vote", json={"visitor": ANN, "choice": side}, headers=SITE).json()
    assert out["choice"] == "tuned" and out["tunedSide"] == side
    # Voting again after the reveal doesn't count
    anon.post(f"{LAB}/blind/{pair['id']}/vote", json={"visitor": ANN, "choice": "left" if side == "right" else "right"}, headers=SITE)
    assert anon.get(f"{LAB}/blind/next", headers=h).json()["done"] == 1
    [r] = anon.get(f"{LAB}/blind/results").json()
    assert r["votes"] == 1 and r["share"] is None and r["tuned"] is None

    for i in range(svc.MIN_VOTES):
        v = f"visitor-{i:020d}"
        p = anon.get(f"{LAB}/blind/next", headers={**SITE, "X-Visitor": v}).json()["pair"]
        anon.post(f"{LAB}/blind/{p['id']}/vote", json={"visitor": v, "choice": "left" if p["left"] == "TUNED" else "right"}, headers=SITE)
    [r] = anon.get(f"{LAB}/blind/results").json()
    assert r["share"] == 1.0 and 0.8 < r["low"] < 1 and r["high"] == pytest.approx(1)


def test_pair_sides_are_mixed():
    ids = [uuid.uuid4() for _ in range(200)]
    assert 60 < sum(svc._tuned_is_left(svc.visitor_hash(ANN), i) for i in ids) < 140


def test_inactive_pairs_are_hidden(client, anon):
    client.post(f"{ADMIN}/lab/pairs", json={"pairs": [{**PAIR, "prompt": "p1"}]})
    pid = client.get(f"{ADMIN}/lab/pairs").json()[0]["id"]
    assert client.patch(f"{ADMIN}/lab/pairs/{pid}", json={"active": False}).json()["active"] is False
    assert anon.get(f"{LAB}/blind/next", headers={**SITE, "X-Visitor": ANN}).json() == {"total": 0, "done": 0, "pair": None}


# ---------- importing logs, and names ----------


def test_seed_lab_is_repeatable(client, anon):
    from scripts import seed_lab

    seed_lab.main()
    runs = anon.get(f"{LAB}/runs").json()
    assert runs and all(r["status"] == "finished" and r["finalScore"] for r in runs)
    with SessionLocal() as db:
        pairs = db.query(BlindPair).count()
    seed_lab.main()
    with SessionLocal() as db:
        assert db.query(BlindPair).count() == pairs > 0 and db.query(TrainingRun).count() == len(runs)


@pytest.mark.parametrize("name", ["lab", "badge", "og"])
def test_new_paths_are_reserved(name):
    with pytest.raises(Exception, match="reserved"):
        repos_svc.check_username(name)
