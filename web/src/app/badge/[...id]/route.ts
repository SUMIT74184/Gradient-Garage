import { getHub } from "@/lib/hub";
import { idFromSegments } from "@/lib/itemRoutes";
import { getReruns } from "@/lib/lab";
import { num } from "@/lib/labFormat";
import { isPreview } from "@/lib/preview";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Close enough for Verdana 11px, which is what badge images conventionally use. */
const width = (s: string) => Math.round([...s].reduce((w, c) => w + (/[iljtf.,:' ]/.test(c) ? 4.2 : /[mwMW%±]/.test(c) ? 10 : /[A-Z]/.test(c) ? 7.8 : 6.7), 0)) + 12;

function svg(label: string, message: string, color: string) {
  const [a, b] = [width(label), width(message)];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${a + b}" height="20" role="img" aria-label="${escape(`${label}: ${message}`)}"><title>${escape(`${label}: ${message}`)}</title><clipPath id="r"><rect width="${a + b}" height="20" rx="3"/></clipPath><g clip-path="url(#r)"><rect width="${a}" height="20" fill="#2b2b2f"/><rect x="${a}" width="${b}" height="20" fill="${color}"/></g><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="${a / 2}" y="14">${escape(label)}</text><text x="${a / 2 + a / 2 + b / 2}" y="14">${escape(message)}</text></g></svg>`;
}

/** README badge: a checkpoint's score and how many people outside the team reproduced it. `?score=<name>` picks the score. */
export async function GET(request: Request, { params }: RouteContext<"/badge/[...id]">) {
  const id = idFromSegments((await params).id).toLowerCase();
  const model = (await getHub()).models.find((m) => m.id.toLowerCase() === id);
  const wanted = new URL(request.url).searchParams.get("score")?.toLowerCase();
  const b = wanted ? model?.benchmarks?.find((x) => x.name.toLowerCase() === wanted) : model?.benchmarks?.[0];
  let body: string;
  if (!model || (wanted && !b)) body = svg("Gradient Garage", "not found", "#6b6b72");
  else if (isPreview(model)) body = svg("Gradient Garage", "in training", "#6b6b72");
  else if (!b) body = svg("Gradient Garage", "no scores yet", "#6b6b72");
  else {
    const n = (await getReruns(model.id))?.summary[model.id]?.[b.name]?.matching ?? 0;
    const score = `${b.name} ${num(b.score)}${b.unit ?? ""}`;
    body = svg(score, n ? `reproduced by ${n}` : "not reproduced yet", n ? "#1a7f4e" : "#6b6b72");
  }
  return new Response(body, {
    status: model ? 200 : 404,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
      // Opened on its own, an SVG is a document; it never needs scripts
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
