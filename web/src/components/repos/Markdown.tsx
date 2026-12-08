/** README / Markdown rendering for repos. Raw HTML is not rendered; relative links and images resolve
 * inside the repo at the same ref; YAML front matter (Hugging Face model cards) becomes chips. */
import Markdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { encPath } from "@/lib/repos-shared";

type FrontMatter = Record<string, string | string[]>;

/** Split `---\nyaml\n---` off the top. Only simple `key: value` and `- item` lists are read. */
export function splitFrontMatter(text: string): { meta: FrontMatter | null; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { meta: null, body: text };
  const meta: FrontMatter = {};
  let key: string | null = null;
  for (const raw of m[1].split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "");
    const item = /^\s+-\s+(.+)$/.exec(line) ?? /^-\s+(.+)$/.exec(line);
    if (item && key) {
      const prev = meta[key];
      meta[key] = [...(Array.isArray(prev) ? prev : prev ? [prev] : []), unquote(item[1])];
      continue;
    }
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (kv) {
      key = kv[1];
      const v = kv[2].trim();
      if (v.startsWith("[") && v.endsWith("]")) meta[key] = v.slice(1, -1).split(",").map((s) => unquote(s.trim())).filter(Boolean);
      else if (v) meta[key] = unquote(v);
    }
  }
  return { meta, body: text.slice(m[0].length) };
}

const unquote = (s: string) => s.replace(/^["']|["']$/g, "");

const META_KEYS: [string, string][] = [
  ["pipeline_tag", "Task"],
  ["license", "License"],
  ["library_name", "Library"],
  ["base_model", "Base model"],
  ["language", "Language"],
  ["datasets", "Datasets"],
  ["tags", "Tags"],
];

function MetaChips({ meta }: { meta: FrontMatter }) {
  const rows = META_KEYS.map(([k, label]) => [label, meta[k]] as const).filter(([, v]) => v && (!Array.isArray(v) || v.length));
  if (!rows.length) return null;
  return (
    <dl className="mb-6 flex flex-wrap gap-x-6 gap-y-3 rounded-lg border border-line bg-ink/40 p-3 text-xs">
      {rows.map(([label, v]) => (
        <div key={label} className="flex flex-wrap items-center gap-1.5">
          <dt className="text-muted">{label}</dt>
          {(Array.isArray(v) ? v : [v!]).slice(0, 12).map((x) => (
            <dd key={x} className="rounded-full border border-line bg-fg/5 px-2 py-0.5 font-mono text-soft">
              {x}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}

function normalize(parts: string[]) {
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === ".") continue;
    if (p === "..") out.pop();
    else out.push(p);
  }
  return out.join("/");
}

export default function RepoMarkdown({ text, fullName, refName, filePath }: { text: string; fullName: string; refName: string; filePath: string }) {
  const { meta, body } = splitFrontMatter(text);
  const dir = filePath.split("/").slice(0, -1);
  const transform = (url: string, key: string) => {
    const safe = defaultUrlTransform(url);
    if (!safe || /^[a-z][a-z0-9+.-]*:/i.test(safe) || safe.startsWith("//") || safe.startsWith("#")) return safe;
    const [pathPart, hash] = safe.split("#", 2);
    const [clean] = pathPart.split("?", 1);
    const target = normalize(clean.startsWith("/") ? clean.slice(1).split("/") : [...dir, ...clean.split("/")]);
    const view = key === "src" ? "raw" : clean.endsWith("/") || !target ? "tree" : "blob";
    return `/${fullName}/${view}/${encPath(refName)}${target ? `/${encPath(target)}` : ""}${hash ? `#${hash}` : ""}`;
  };
  return (
    <div className="markdown-body">
      {meta && <MetaChips meta={meta} />}
      <Markdown
        remarkPlugins={[remarkGfm]}
        urlTransform={transform}
        components={{
          // eslint-disable-next-line @typescript-eslint/no-unused-vars -- `node` must not reach the DOM
          a: ({ href, children, node: _node, ...rest }) => {
            const external = !!href && /^https?:\/\//i.test(href);
            return (
              <a href={href} {...rest} {...(external ? { target: "_blank", rel: "noopener nofollow ugc" } : {})}>
                {children}
              </a>
            );
          },
          // eslint-disable-next-line @next/next/no-img-element, @typescript-eslint/no-unused-vars -- user content; `node` must not reach the DOM
          img: ({ src, alt, node: _node, ...rest }) => <img src={typeof src === "string" ? src : undefined} alt={alt ?? ""} loading="lazy" {...rest} />,
        }}
      >
        {body}
      </Markdown>
    </div>
  );
}
