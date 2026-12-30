/**
 * The Place Names models, run with plain JavaScript: a character-level network small enough (31K
 * weights) that it needs no library. The maths mirrors `forward()` in examples/placenames/run.py.
 */

type Tensor = { shape: number[]; data: Float32Array };
export type PlaceNames = { vocab: string; context: number; params: number; t: Record<"E" | "W1" | "b1" | "W2" | "b2", Tensor> };
export type PlaceNamesFile = { vocab: string; context: number; params: number; tensors: Record<string, { shape: number[]; data: string }> };

export function decode(file: PlaceNamesFile): PlaceNames {
  const t = Object.fromEntries(
    Object.entries(file.tensors).map(([k, v]) => {
      const raw = atob(v.data);
      const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
      // The export is little-endian float32, which is what every browser's Float32Array uses
      return [k, { shape: v.shape, data: new Float32Array(bytes.buffer) }];
    }),
  ) as PlaceNames["t"];
  return { vocab: file.vocab, context: file.context, params: file.params, t };
}

/** Probability of each next character, given the last `context` character ids. */
export function nextProbs(m: PlaceNames, ids: number[], temperature = 1): number[] {
  const { E, W1, b1, W2, b2 } = m.t;
  const dim = E.shape[1];
  const hidden = W1.shape[1];
  const out = W2.shape[1];
  const h = new Float64Array(b1.data);
  ids.forEach((id, pos) => {
    for (let d = 0; d < dim; d++) {
      const x = E.data[id * dim + d];
      const row = (pos * dim + d) * hidden;
      for (let j = 0; j < hidden; j++) h[j] += x * W1.data[row + j];
    }
  });
  const logits = Array.from(b2.data);
  for (let j = 0; j < hidden; j++) {
    const a = Math.tanh(h[j]);
    for (let k = 0; k < out; k++) logits[k] += a * W2.data[j * out + k];
  }
  const max = Math.max(...logits);
  const exp = logits.map((l) => Math.exp((l - max) / temperature));
  const sum = exp.reduce((a, b) => a + b, 0);
  return exp.map((e) => e / sum);
}

/** Keeps only the characters the model knows. */
export const cleanPrefix = (m: PlaceNames, text: string) =>
  [...text.normalize("NFKD").toLowerCase()].filter((c) => c !== "." && m.vocab.includes(c)).slice(0, 12).join("");

const titleCase = (s: string) => s.replace(/[a-z]+/g, (w) => w[0].toUpperCase() + w.slice(1));

export function generate(m: PlaceNames, prefix: string, temperature = 1, random: () => number = Math.random): string {
  const ids: number[] = new Array(m.context).fill(0);
  let name = prefix;
  for (const c of prefix) ids.push(m.vocab.indexOf(c));
  while (name.length < 30) {
    const p = nextProbs(m, ids.slice(-m.context), temperature);
    let r = random();
    let k = 0;
    while (k < p.length - 1 && (r -= p[k]) > 0) k++;
    if (k === 0) break; // "." ends the name
    ids.push(k);
    name += m.vocab[k];
  }
  return titleCase(name.trim());
}

/** `count` different names (fewer when the model keeps repeating itself). */
export function generateMany(m: PlaceNames, prefix: string, count: number, temperature = 1): string[] {
  const names = new Set<string>();
  for (let tries = 0; names.size < count && tries < count * 6; tries++) {
    const n = generate(m, prefix, temperature);
    if (n.length > prefix.length || !prefix) names.add(n);
  }
  return [...names];
}
