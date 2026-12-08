"use client";

import { useState } from "react";
import { CodeBlock, DrawerSection } from "@/components/ui";
import {
  DEFAULT_DEVICE,
  DEVICES,
  PRECISIONS,
  TRAINING_MODES,
  formatGB,
  inferenceGB,
  parseParams,
  smallestGpu,
  usableGB,
} from "@/lib/hardware";
import type { MLModel } from "@/lib/types";

type Snippet = { id: string; label: string; code: string; note?: string };

const name = (id: string) => id.split("/").pop() ?? id;

/** Ways to run it, each only when it applies to this model. */
function snippets(m: MLModel): Snippet[] {
  const out: Snippet[] = [];
  const hf = m.library === "transformers" || m.library === "peft" || !m.library;
  const llm = m.task === "text-generation";
  if (hf && llm) {
    out.push({
      id: "4bit",
      label: "Transformers · 4-bit",
      note: "Needs a CUDA GPU and `pip install transformers accelerate bitsandbytes`",
      code: `from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

model = AutoModelForCausalLM.from_pretrained(
    "${m.id}",
    quantization_config=BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4"),
    device_map="auto",
)
tokenizer = AutoTokenizer.from_pretrained("${m.id}")`,
    });
  }
  if (m.gguf) {
    out.push({ id: "ollama", label: "Ollama", note: "Pulls the GGUF weights from Hugging Face", code: `ollama run hf.co/${m.gguf}` });
    out.push({ id: "llamacpp", label: "llama.cpp", code: `llama-cli -hf ${m.gguf} -p "Hello!"` });
  }
  if (m.library === "transformers" || m.library === "sentence-transformers") {
    out.push({
      id: "onnx",
      label: "Export to ONNX",
      note: "For CPU and edge runtimes; `pip install optimum[exporters]`",
      code: `optimum-cli export onnx --model ${m.id} ${name(m.id)}-onnx/`,
    });
  }
  return out;
}

function Meter({ used, capacity }: { used: number; capacity: number }) {
  const pct = Math.min(100, (used / capacity) * 100);
  const fits = used <= capacity;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-fg/5" aria-hidden="true">
      <div className={`h-full rounded-full ${fits ? "bg-emerald-400/70" : "bg-red-400/70"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function Fit({ ok }: { ok: boolean }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300">
      <span aria-hidden="true">✓</span> Fits
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-red-300">
      <span aria-hidden="true">✕</span> Too big
    </span>
  );
}

/** "Will it run on my machine?": memory per precision and per fine-tuning method, against a picked device. */
export default function HardwarePanel({ model }: { model: MLModel }) {
  const params = parseParams(model.params);
  const [deviceId, setDeviceId] = useState(DEFAULT_DEVICE);
  const ways = snippets(model);
  const [way, setWay] = useState(ways[0]?.id);
  if (!params) return null;

  const device = DEVICES.find((d) => d.id === deviceId) ?? DEVICES[0];
  const cap = usableGB(device);
  const fp16 = inferenceGB(params, 2);
  const minGpu = smallestGpu(fp16);
  const current = ways.find((w) => w.id === way) ?? ways[0];

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-line bg-surface p-4">
        <div>
          <div className="text-2xl font-semibold tabular-nums text-fg">{formatGB(fp16)}</div>
          <div className="text-xs text-muted">
            to run {model.params} parameters at FP16{minGpu ? ` · smallest GPU listed that fits: ${minGpu.label.split(" · ")[0]}` : " · needs more than one GPU"}
          </div>
        </div>
        <label className="text-xs text-muted">
          Your hardware
          <select
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            className="mt-1 block w-64 cursor-pointer rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-fg outline-none focus:border-brand/60"
          >
            {DEVICES.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <DrawerSection title="Run it (inference)">
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {PRECISIONS.map((p) => {
              const gb = inferenceGB(params, p.bytes);
              return (
                <li key={p.id} className="space-y-1.5 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-fg">
                      {p.label} <span className="text-xs text-muted">· {p.note}</span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-fg">{formatGB(gb)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Meter used={gb} capacity={cap} />
                    <span className="w-16 shrink-0 text-right">
                      <Fit ok={gb <= cap} />
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </DrawerSection>

        <DrawerSection title="Fine-tune it">
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {TRAINING_MODES.map((t) => {
              const gb = t.gb(params);
              return (
                <li key={t.id} className="space-y-1.5 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-fg" title={t.note}>
                      {t.label}
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-fg">{formatGB(gb)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Meter used={gb} capacity={cap} />
                    <span className="w-16 shrink-0 text-right">
                      <Fit ok={gb <= cap} />
                    </span>
                  </div>
                  <p className="text-xs text-muted">{t.note}</p>
                </li>
              );
            })}
          </ul>
        </DrawerSection>
      </div>

      <p className="text-xs leading-relaxed text-muted">
        Estimates for one request with a short context: weights plus about 20% for activations and cache. Long
        prompts, big batches and training sequence length all add more. Usable memory on {device.label} is taken as{" "}
        {formatGB(cap)}.
      </p>

      {current && (
        <DrawerSection title="Ways to run it">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1 rounded-lg border border-line p-0.5" role="tablist">
              {ways.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  role="tab"
                  aria-selected={w.id === current.id}
                  onClick={() => setWay(w.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${w.id === current.id ? "bg-fg/10 text-fg" : "text-muted hover:text-fg"}`}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <CodeBlock code={current.code} />
            {current.note && <p className="text-xs text-muted">{current.note.replace(/`/g, "")}</p>}
          </div>
        </DrawerSection>
      )}
    </div>
  );
}
