import { NextResponse } from "next/server";
import { getHub } from "@/lib/hub";
import { TRY_MAX_BYTES, canTry, tryItEnabled, type TryResult } from "@/lib/tryIt";

/**
 * "Try it" on a checkpoint page: runs one request through Hugging Face Inference with the
 * site's token. Only for checkpoints listed on this site, rate limited per visitor.
 */

const HF = "https://router.huggingface.co";
const WINDOW_MS = 60_000;
const PER_WINDOW = 8;
const hits = new Map<string, number[]>();

function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > PER_WINDOW;
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function hfError(res: Response) {
  const body = (await res.json().catch(() => ({}))) as { error?: unknown; estimated_time?: number };
  const msg = typeof body.error === "string" ? body.error : "";
  if (res.status === 503 && body.estimated_time) return `The model is starting up; try again in about ${Math.ceil(body.estimated_time)} seconds.`;
  if (res.status === 404) return "This checkpoint isn't served by Hugging Face Inference yet.";
  if (res.status === 401 || res.status === 403) return "The site's Hugging Face token was refused.";
  if (res.status === 429) return "Hugging Face is rate limiting this site; try again in a minute.";
  return msg || `Hugging Face returned an error (${res.status}).`;
}

export async function POST(request: Request) {
  if (!tryItEnabled()) return fail("Live inference isn't switched on for this site.", 503);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  if (limited(ip)) return fail("That's a lot of requests; wait a minute and try again.", 429);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Send the input as a form.", 400);
  }
  const id = String(form.get("model") ?? "").toLowerCase();
  const model = (await getHub()).models.find((m) => m.id.toLowerCase() === id);
  if (!model) return fail("Unknown checkpoint.", 404);
  if (!canTry(model.task)) return fail("This kind of checkpoint can't be tried here.", 400);

  const headers = { Authorization: `Bearer ${process.env.HF_TOKEN}` };
  const url = `${HF}/hf-inference/models/${model.id}`;
  const text = String(form.get("text") ?? "").slice(0, 4000);
  const signal = AbortSignal.timeout(30_000);

  try {
    let res: Response;
    switch (model.task) {
      case "text-generation":
        if (!text.trim()) return fail("Type a prompt first.", 400);
        res = await fetch(`${HF}/v1/chat/completions`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ model: model.id, messages: [{ role: "user", content: text }], max_tokens: 256 }),
          signal,
        });
        break;
      case "text-classification":
        if (!text.trim()) return fail("Type some text first.", 400);
        res = await fetch(url, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ inputs: text }), signal });
        break;
      case "sentence-similarity": {
        const sentences = form.getAll("sentence").map(String).map((s) => s.slice(0, 1000)).filter((s) => s.trim()).slice(0, 5);
        if (!text.trim() || !sentences.length) return fail("Fill in the sentence and at least one to compare.", 400);
        res = await fetch(url, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ inputs: { source_sentence: text, sentences } }),
          signal,
        });
        const scores = res.ok ? ((await res.json()) as number[]) : null;
        if (!scores) return fail(await hfError(res), 502);
        return NextResponse.json({ kind: "labels", labels: sentences.map((s, i) => ({ label: s, score: scores[i] ?? 0 })) } satisfies TryResult);
      }
      default: {
        const file = form.get("file");
        if (!(file instanceof File) || !file.size) return fail("Choose a file first.", 400);
        if (file.size > TRY_MAX_BYTES) return fail("Files up to 5 MB, please.", 413);
        const wanted = model.task === "automatic-speech-recognition" ? "audio/" : "image/";
        if (!file.type.startsWith(wanted)) return fail(`That doesn't look like ${wanted === "audio/" ? "an audio file" : "an image"}.`, 415);
        res = await fetch(url, { method: "POST", headers: { ...headers, "Content-Type": file.type }, body: await file.arrayBuffer(), signal });
      }
    }
    if (!res.ok) return fail(await hfError(res), 502);
    const out = (await res.json()) as unknown;

    let result: TryResult;
    if (model.task === "text-generation") {
      const c = out as { choices?: { message?: { content?: string } }[] };
      result = { kind: "text", text: c.choices?.[0]?.message?.content ?? "" };
    } else if (model.task === "automatic-speech-recognition") {
      result = { kind: "text", text: (out as { text?: string }).text ?? "" };
    } else if (model.task === "object-detection") {
      result = { kind: "boxes", boxes: (out as Extract<TryResult, { kind: "boxes" }>["boxes"]).slice(0, 30) };
    } else {
      // Classifiers answer [{label, score}] or [[{label, score}]]
      const flat = (Array.isArray(out) && Array.isArray(out[0]) ? out[0] : out) as { label: string; score: number }[];
      result = { kind: "labels", labels: [...flat].sort((a, b) => b.score - a.score).slice(0, 5) };
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") return fail("The model took too long to answer.", 504);
    return fail("Couldn't reach Hugging Face.", 502);
  }
}
