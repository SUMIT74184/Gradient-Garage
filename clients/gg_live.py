"""Stream a training run to the Live training page. One file, standard library only: copy it next to your script.

    from gg_live import LiveRun

    run = LiveRun.start("Whisper Small Hindi, run 3", metric="WER", unit="%", lower_is_better=True,
                        total_steps=5000, model="you/whisper-small-hi", config={"lr": 1e-5})
    run.log(step, train_loss=0.42, eval_wer=31.0)
    run.note("failed", "Learning rate 1e-3 diverged after 200 steps", step=200)
    run.finish(score=18.2)

Set GG_API_URL (the API's address, e.g. http://127.0.0.1:8000) and GG_TOKEN (an access token with write
access, from /account#tokens, of an Owner or Editor account). With either one missing, nothing is sent.
Every event is also written to a .jsonl file, so a run can be added later:

    cd api && .venv/bin/python -m scripts.import_run ../path/to/run.jsonl

Network problems never stop your training: unsent points are kept and retried with the next batch.
With Hugging Face's Trainer, pass `callbacks=[run.trainer_callback()]`.
"""

import json
import math
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def system_load() -> dict:
    """GPU use from nvidia-smi when there is one, and the CPU load as a share of all cores."""
    out = {}
    try:
        out["cpu"] = round(min(100.0, os.getloadavg()[0] / (os.cpu_count() or 1) * 100), 1)
    except OSError:
        pass
    if shutil.which("nvidia-smi"):
        try:
            text = subprocess.run(
                ["nvidia-smi", "--query-gpu=utilization.gpu,memory.used,memory.total", "--format=csv,noheader,nounits"],
                capture_output=True, text=True, timeout=5, check=True,
            ).stdout
            rows = [[float(x) for x in line.split(",")] for line in text.strip().splitlines()]
            out["gpu"] = [r[0] for r in rows]
            out["gpuMemory"] = [round(r[1] / r[2] * 100, 1) for r in rows]
        except (subprocess.SubprocessError, ValueError, OSError, ZeroDivisionError):
            pass
    return out


class LiveRun:
    def __init__(self, info: dict, log_file: str | None, send_every: float = 3.0):
        self.info = info
        self.send_every = send_every
        self.url = os.environ.get("GG_API_URL", "").rstrip("/")
        self.token = os.environ.get("GG_TOKEN", "")
        self.slug: str | None = None
        self._points: list[dict] = []
        self._sent_at = 0.0
        self._file = open(log_file, "w", encoding="utf-8") if log_file else None
        self._write({"type": "run", "startedAt": _now(), **info})
        if self.url and self.token:
            made = self._post("/lab/runs", info)
            if made:
                self.slug = made["slug"]
                print(f"[gg_live] streaming to /lab/live/{self.slug}", file=sys.stderr)

    @classmethod
    def start(cls, title: str, *, metric: str, unit: str = "", lower_is_better: bool = False, total_steps: int | None = None,
              model: str | None = None, description: str = "", hardware: str = "", config: dict | None = None,
              log_file: str | None = "run.jsonl") -> "LiveRun":
        info = {
            "title": title, "metricName": metric, "metricUnit": unit, "lowerIsBetter": lower_is_better,
            "totalSteps": total_steps, "modelSlug": model, "description": description, "hardware": hardware,
            "config": config or {},
        }
        return cls(info, log_file)

    def log(self, step: int, **metrics: float) -> None:
        finite = {k: float(v) for k, v in metrics.items() if math.isfinite(float(v))}
        if len(finite) < len(metrics):
            print(f"[gg_live] step {step}: skipped values that aren't finite numbers; the run may have diverged", file=sys.stderr)
        if not finite:
            return
        point = {"step": int(step), "metrics": finite, "system": system_load(), "at": _now()}
        self._write({"type": "point", **point})
        self._points.append(point)
        if time.monotonic() - self._sent_at >= self.send_every:
            self._flush()

    def note(self, kind: str, text: str, step: int | None = None) -> None:
        """kind: "worked", "failed" or "note". Failed notes also appear in the public failure log."""
        body = {"kind": kind, "text": text, "step": step}
        self._write({"type": "note", "at": _now(), **body})
        if self.slug:
            self._post(f"/lab/runs/{self.slug}/notes", body)

    def finish(self, score: float | None = None, status: str = "finished") -> None:
        self._write({"type": "finish", "at": _now(), "score": score, "status": status})
        if self.slug:
            for _ in range(3):
                if self._flush():
                    break
                time.sleep(2)
            self._post(f"/lab/runs/{self.slug}/finish", {"score": score, "status": status})
        if self._file:
            self._file.close()

    def trainer_callback(self):
        """A transformers TrainerCallback that forwards everything the Trainer logs."""
        from transformers import TrainerCallback

        run = self

        class _Callback(TrainerCallback):
            def on_log(self, args, state, control, logs=None, **kw):
                numbers = {k: v for k, v in (logs or {}).items() if isinstance(v, (int, float))}
                if numbers:
                    run.log(state.global_step, **numbers)

        return _Callback()

    # ---------- internals ----------

    def _write(self, event: dict) -> None:
        if self._file:
            self._file.write(json.dumps(event, ensure_ascii=False) + "\n")
            self._file.flush()

    def _flush(self) -> bool:
        self._sent_at = time.monotonic()
        while self.slug and self._points:
            batch = self._points[:200]
            if self._post(f"/lab/runs/{self.slug}/log", {"points": batch}) is None:
                return False
            del self._points[: len(batch)]
        if not self.slug:
            self._points.clear()
        return True

    def _post(self, path: str, body: dict) -> dict | None:
        req = urllib.request.Request(
            f"{self.url}/api/v1{path}", data=json.dumps(body).encode(), method="POST",
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {self.token}"},
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as res:
                return json.loads(res.read() or b"{}")
        except urllib.error.HTTPError as e:
            print(f"[gg_live] {path}: HTTP {e.code} {e.read()[:300].decode(errors='replace')}", file=sys.stderr)
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            print(f"[gg_live] {path}: {e}; training continues", file=sys.stderr)
        return None
