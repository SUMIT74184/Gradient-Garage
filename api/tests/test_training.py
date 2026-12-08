"""Training reports, GGUF repos and benchmark provenance: admin round trip, public output, validation, CSV."""

from tests.conftest import ADMIN, make_model
from tests.test_tools import export, upload

REPORT = {
    "summary": "SFT then DPO",
    "method": "SFT → DPO",
    "hardware": "4× A100 80GB",
    "gpuHours": 46,
    "costUsd": 74,
    "trainedAt": "2026-09-28",
    "hyperparameters": {"learning_rate": "2e-5", "epochs": 3, "packing": True},
    "dataMix": [{"name": "ultrachat", "share": 78, "note": "SFT"}, {"name": "ultrafeedback", "share": 22}],
    "curves": [{"title": "Loss", "xLabel": "step", "series": [{"label": "train", "points": [[0, 1.9], [100, 1.2]]}]}],
    "findings": [{"result": "failed", "text": "beta 0.5 over-optimised"}],
    "logsUrl": "https://wandb.ai/acme/nova",
}
BENCH = {
    "name": "MMLU",
    "score": 41.7,
    "unit": "%",
    "command": "evalkit run acme/nova --suite mmlu",
    "evaluatedAt": "2026-10-01",
    "commit": "9c1e4fa",
    "outputsUrl": "https://huggingface.co/datasets/acme/evals",
}


def publish(client, item):
    r = client.post(f"{ADMIN}/content/{item['id']}/publish", json={"version": item["version"]})
    assert r.status_code == 200, r.text
    return client.get("/api/v1/public/hub").json()["models"][0]


def test_training_gguf_and_provenance_round_trip(client):
    item = make_model(client, training=REPORT, gguf="acme/nova-GGUF", benchmarks=[BENCH, {"name": "MT-Bench", "score": 5.8}])
    assert item["training"]["curves"][0]["series"][0]["points"] == [[0.0, 1.9], [100.0, 1.2]]
    assert item["training"]["hyperparameters"] == {"learning_rate": "2e-5", "epochs": 3, "packing": True}
    assert item["benchmarks"][0]["evaluatedAt"] == "2026-10-01"

    public = publish(client, item)
    assert public["gguf"] == "acme/nova-GGUF"
    assert public["training"]["hardware"] == "4× A100 80GB"
    assert public["training"]["trainedAt"] == "2026-09-28"
    assert "lowerIsBetter" not in public["training"]["curves"][0]
    assert public["benchmarks"][0] == BENCH
    # A score without provenance stays as short as before
    assert public["benchmarks"][1] == {"name": "MT-Bench", "score": 5.8}


def test_clearing_the_training_report(client):
    item = make_model(client, training=REPORT)
    r = client.patch(f"{ADMIN}/content/{item['id']}", json={"version": 1, "training": None})
    assert r.status_code == 200, r.text
    assert r.json()["training"] is None
    assert "training" not in publish(client, r.json())


def test_training_report_validation(client):
    bad = [
        {**REPORT, "logsUrl": "javascript:alert(1)"},
        {**REPORT, "dataMix": [{"name": "x", "share": 140}]},
        {**REPORT, "findings": [{"result": "maybe", "text": "x"}]},
        {**REPORT, "unknownField": 1},
        {**REPORT, "curves": [{"title": "Loss", "series": []}]},
    ]
    for training in bad:
        r = client.post(f"{ADMIN}/content", json={"type": "model", "slug": "acme/bad", "name": "Bad", "training": training})
        assert r.status_code == 422, training
    r = client.post(
        f"{ADMIN}/content",
        json={"type": "model", "slug": "acme/bad", "name": "Bad", "benchmarks": [{**BENCH, "outputsUrl": "ftp://x"}]},
    )
    assert r.status_code == 422


def test_csv_round_trip_keeps_training(client):
    make_model(client, training=REPORT, benchmarks=[BENCH])
    make_model(client, slug="acme/plain", name="Plain")
    plan = upload(client, export(client))
    assert plan["summary"]["unchanged"] == 2 and plan["summary"]["error"] == 0, plan
