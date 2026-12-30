"""Place Names: a character-level language model small enough to train on a laptop CPU in about a minute.

It learns how town names are spelled, then invents new ones. The base model learns from every country
except India; the fine-tune continues on Indian towns. Needs Python 3.10+ and numpy, nothing else.

    python run.py data path/to/cities1000.zip     # optional: rebuild data/ from GeoNames
    python run.py train                           # base model            → out/placenames-base.npz
    python run.py finetune                        # continue on India      → out/placenames-india.npz
    python run.py eval weights/placenames-india.npz   # held-out perplexity on both test sets
    python run.py sample weights/placenames-india.npz --prefix ra
    python run.py export weights/placenames-india.npz weights.json   # for the browser demo
    python run.py pairs pairs.json                # the site's blind test: both models, same prompts

weights/ holds the two published models; training writes to out/.

Data: GeoNames (https://www.geonames.org), CC BY 4.0. data/*.txt hold the names used here, one per line.
"""

import argparse
import base64
import json
import os
import platform
import re
import sys
import time
import zipfile
import zlib
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "clients"))
from gg_live import LiveRun  # noqa: E402

VOCAB = ".abcdefghijklmnopqrstuvwxyz -'"  # "." marks the start and the end of a name
INDEX = {c: i for i, c in enumerate(VOCAB)}
NAME = re.compile(r"^[a-z][a-z '\-]{1,23}$")
OUT = HERE / "out"


# ---------- data ----------


def build_data(archive: str) -> None:
    india, world = set(), set()
    with zipfile.ZipFile(archive) as z:
        for line in z.open(z.namelist()[0]):
            f = line.decode("utf-8").split("\t")
            name = f[2].strip().lower()
            if NAME.match(name):
                (india if f[8] == "IN" else world).add(name)
    world -= india  # the base model must never see a name from the India test set
    rng = np.random.default_rng(0)
    world = sorted(rng.choice(sorted(world), size=60_000, replace=False).tolist())
    (HERE / "data").mkdir(exist_ok=True)
    (HERE / "data/world.txt").write_text("\n".join(world) + "\n")
    (HERE / "data/india.txt").write_text("\n".join(sorted(india)) + "\n")
    print(f"world {len(world)}  india {len(india)}")


def load(name: str) -> tuple[list[str], list[str]]:
    """→ (train, test). The split depends only on the name's checksum, so it's the same on every machine."""
    names = (HERE / f"data/{name}.txt").read_text().splitlines()
    test = [n for n in names if zlib.crc32(n.encode()) % 10 == 0]
    return [n for n in names if zlib.crc32(n.encode()) % 10], test


def windows(names: list[str], context: int) -> tuple[np.ndarray, np.ndarray]:
    xs, ys = [], []
    for n in names:
        ids = [0] * context + [INDEX[c] for c in n] + [0]
        for i in range(context, len(ids)):
            xs.append(ids[i - context : i])
            ys.append(ids[i])
    return np.array(xs, np.int32), np.array(ys, np.int32)


# ---------- model: embeddings → tanh layer → softmax ----------


def init(context: int, dim: int, hidden: int, seed: int) -> dict[str, np.ndarray]:
    r = np.random.default_rng(seed)
    v = len(VOCAB)
    return {
        "E": r.normal(0, 0.1, (v, dim)).astype(np.float32),
        "W1": (r.normal(0, 1, (context * dim, hidden)) * (5 / 3) / (context * dim) ** 0.5).astype(np.float32),
        "b1": np.zeros(hidden, np.float32),
        "W2": (r.normal(0, 1, (hidden, v)) * 0.01).astype(np.float32),
        "b2": np.zeros(v, np.float32),
    }


def forward(p, x):
    e = p["E"][x].reshape(len(x), -1)
    h = np.tanh(e @ p["W1"] + p["b1"])
    logits = h @ p["W2"] + p["b2"]
    logits -= logits.max(1, keepdims=True)
    q = np.exp(logits)
    q /= q.sum(1, keepdims=True)
    return e, h, q


def loss_of(p, x, y, chunk=8192) -> float:
    total = 0.0
    for i in range(0, len(x), chunk):
        q = forward(p, x[i : i + chunk])[2]
        total -= np.log(np.maximum(q[np.arange(len(q)), y[i : i + chunk]], 1e-12)).sum()
    return float(total / len(x))


def grads(p, x, y):
    n = len(x)
    e, h, q = forward(p, x)
    loss = -np.log(np.maximum(q[np.arange(n), y], 1e-12)).mean()
    d2 = q
    d2[np.arange(n), y] -= 1
    d2 /= n
    d1 = (d2 @ p["W2"].T) * (1 - h * h)
    de = (d1 @ p["W1"].T).reshape(-1, p["E"].shape[1])
    ge = np.zeros_like(p["E"])
    np.add.at(ge, x.reshape(-1), de)
    return float(loss), {"E": ge, "W1": e.T @ d1, "b1": d1.sum(0), "W2": h.T @ d2, "b2": d2.sum(0)}


def fit(p, train, evals, *, steps, lr, batch, seed, run: LiveRun | None, schedule="cosine", log_every=100, only=None):
    """Adam. `evals` maps a metric name to its (x, y) held-out set; `only` limits which tensors train. Returns the last evaluation."""
    x, y = train
    rng = np.random.default_rng(seed)
    m = {k: np.zeros_like(v) for k, v in p.items()}
    s = {k: np.zeros_like(v) for k, v in p.items()}
    recent, last = [], {}
    for step in range(1, steps + 1):
        rate = lr * (0.5 * (1 + np.cos(np.pi * step / steps)) * 0.98 + 0.02) if schedule == "cosine" else lr
        rate *= min(1.0, step / 200)
        i = rng.integers(0, len(x), batch)
        loss, g = grads(p, x[i], y[i])
        recent.append(loss)
        for k in only or p:
            m[k] = 0.9 * m[k] + 0.1 * g[k]
            s[k] = 0.999 * s[k] + 0.001 * g[k] ** 2
            p[k] -= (rate * (m[k] / (1 - 0.9**step)) / (np.sqrt(s[k] / (1 - 0.999**step)) + 1e-8)).astype(np.float32)
        if step % log_every == 0 or step == steps or step == 1:
            metrics = {"train_loss": round(float(np.mean(recent)), 4)}
            recent.clear()
            if step % (log_every * 5) == 0 or step == steps or step == 1:
                last = {name: round(loss_of(p, *data), 4) for name, data in evals.items()}
                metrics |= last
                print(f"step {step:6d}  " + "  ".join(f"{k} {v:.4f}" for k, v in metrics.items()), flush=True)
            if run:
                run.log(step, **metrics)
    return last


# ---------- commands ----------


def save(path: Path, p) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    np.savez(path, **p)


def read(path: str) -> dict[str, np.ndarray]:
    with np.load(path) as z:
        return {k: z[k] for k in z.files}


def context_of(p) -> int:
    return p["W1"].shape[0] // p["E"].shape[1]


def evaluate(p) -> dict[str, float]:
    c = context_of(p)
    return {name: float(np.exp(loss_of(p, *windows(load(name)[1], c)))) for name in ("india", "world")}


def generate(p, prefix: str, rng, temperature=0.8, limit=24) -> str:
    c = context_of(p)
    out = prefix.lower()
    while len(out) < limit:
        ids = ([0] * c + [INDEX[ch] for ch in out])[-c:]
        q = forward(p, np.array([ids]))[2][0]
        q = q ** (1 / temperature)
        k = int(rng.choice(len(q), p=q / q.sum()))
        if k == 0:
            if len(out) > 2:
                break
            continue
        out += VOCAB[k]
    return out.strip()


PREFIXES = ["ra", "ko", "ma", "san", "be", "vi", "ch", "pa", "na", "th", "ba", "gu"]


def build_pairs(target: str) -> None:
    """The first five different names from each model per prefix, seed 0. Nothing is picked by hand."""
    models = {k: read(str(HERE / f"weights/placenames-{k}.npz")) for k in ("base", "india")}
    pairs = []
    for i, prefix in enumerate(PREFIXES):
        lists = {}
        for name, p in models.items():
            rng, names = np.random.default_rng(i), []
            while len(names) < 5:
                n = generate(p, prefix, rng).title()
                if n not in names:
                    names.append(n)
            lists[name] = "\n".join(names)
        pairs.append({
            "baseSlug": "gradient-garage/placenames-base", "tunedSlug": "gradient-garage/placenames-india",
            "question": "Which list sounds more like towns in India?", "prompt": f"Five invented town names starting with “{prefix.title()}”",
            "baseOutput": lists["base"], "tunedOutput": lists["india"],
        })
    Path(target).write_text(json.dumps(pairs, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{target}: {len(pairs)} pairs")


def cpu_name() -> str:
    try:
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                return re.sub(r" with .*Graphics.*$", "", line.split(":", 1)[1].strip())
    except OSError:
        pass
    return platform.processor() or platform.machine()


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("data"); a.add_argument("archive")
    for name, steps, lr in (("train", 20_000, 3e-3), ("finetune", 4_000, 1e-3)):
        a = sub.add_parser(name)
        a.add_argument("--steps", type=int, default=steps)
        a.add_argument("--lr", type=float, default=lr)
        a.add_argument("--batch", type=int, default=512)
        a.add_argument("--seed", type=int, default=0)
        a.add_argument("--schedule", choices=["cosine", "constant"], default="cosine")
        a.add_argument("--context", type=int, default=8)
        a.add_argument("--dim", type=int, default=16)
        a.add_argument("--hidden", type=int, default=192)
        a.add_argument("--data", choices=["world", "india"], default="world" if name == "train" else "india")
        a.add_argument("--out", default=str(OUT / ("placenames-base.npz" if name == "train" else "placenames-india.npz")))
        a.add_argument("--log", default=None, help="write the run's events to this .jsonl file")
        a.add_argument("--title", default=None)
        if name == "finetune":
            a.add_argument("--base", default=str(OUT / "placenames-base.npz"))
            a.add_argument("--freeze", action="store_true", help="only train the output layer")
    a = sub.add_parser("eval"); a.add_argument("weights")
    a = sub.add_parser("sample"); a.add_argument("weights", nargs="?", default=str(HERE / "weights/placenames-india.npz")); a.add_argument("--prefix", default=""); a.add_argument("-n", type=int, default=10)
    a.add_argument("--seed", type=int, default=0); a.add_argument("--temperature", type=float, default=0.8)
    a = sub.add_parser("export"); a.add_argument("weights"); a.add_argument("target")
    a = sub.add_parser("pairs"); a.add_argument("target")
    args = ap.parse_args()

    if args.cmd == "data":
        return build_data(args.archive)
    if args.cmd == "eval":
        r = evaluate(read(args.weights))
        print(f"India perplexity {r['india']:.3f}\nWorld perplexity {r['world']:.3f}")
        return
    if args.cmd == "sample":
        p, rng = read(args.weights), np.random.default_rng(args.seed)
        for _ in range(args.n):
            print(generate(p, args.prefix, rng, args.temperature).title())
        return
    if args.cmd == "pairs":
        return build_pairs(args.target)
    if args.cmd == "export":
        p = read(args.weights)
        body = {
            "vocab": VOCAB, "context": context_of(p), "params": int(sum(v.size for v in p.values())),
            "tensors": {k: {"shape": list(v.shape), "data": base64.b64encode(v.astype("<f4").tobytes()).decode()} for k, v in p.items()},
        }
        Path(args.target).write_text(json.dumps(body))
        print(f"{args.target}: {body['params']} parameters")
        return

    fine = args.cmd == "finetune"
    p = read(args.base) if fine else init(args.context, args.dim, args.hidden, args.seed)
    c = context_of(p)
    train, _ = load(args.data)
    evals = {f"{n}_loss": windows(load(n)[1], c) for n in ("india", "world")}
    config = {"steps": args.steps, "learning_rate": args.lr, "schedule": args.schedule, "batch_size": args.batch, "context": c,
              "embedding_dim": p["E"].shape[1], "hidden_units": p["W1"].shape[1], "parameters": int(sum(v.size for v in p.values())),
              "optimizer": "Adam", "seed": args.seed, "train_names": len(train)}
    threads = int(os.environ.get("OMP_NUM_THREADS") or os.cpu_count() or 1)
    score_on = "India" if fine or args.data == "india" else "World"
    run = LiveRun.start(
        args.title or f"Place Names {'India fine-tune' if fine else 'base'}", metric=f"{score_on} perplexity", lower_is_better=True, total_steps=args.steps,
        model=f"gradient-garage/placenames-{'india' if fine else 'base'}",
        description=(HERE / "about.txt").read_text().strip() if (HERE / "about.txt").exists() else "",
        hardware=f"{cpu_name()} (CPU only, {threads} thread{'' if threads == 1 else 's'})", config=config, log_file=args.log,
    )
    started = time.time()
    try:
        last = fit(p, windows(train, c), evals, steps=args.steps, lr=args.lr, batch=args.batch, seed=args.seed, run=run,
                   schedule=args.schedule, only=("W2", "b2") if fine and args.freeze else None)
    except KeyboardInterrupt:
        run.finish(status="stopped")
        raise
    save(Path(args.out), p)
    r = evaluate(p)
    run.finish(score=round(r[score_on.lower()], 3))
    print(json.dumps({"out": args.out, "seconds": round(time.time() - started, 1), "india": round(r["india"], 3), "world": round(r["world"], 3), **last}))


if __name__ == "__main__":
    main()
