/** Server-side syntax highlighting for repo files and diffs (Shiki, output is escaped HTML). */
import { bundledLanguages, getSingletonHighlighter, type BundledLanguage } from "shiki";

const THEME = "github-dark-default";
/** Bigger files are shown as plain text: highlighting them costs more than it helps. */
const MAX_CHARS = 400_000;

const BY_EXT: Record<string, string> = {
  py: "python", pyi: "python", ipynb: "json", js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "jsx",
  ts: "typescript", mts: "typescript", cts: "typescript", tsx: "tsx", json: "json", jsonl: "json", md: "markdown",
  markdown: "markdown", yml: "yaml", yaml: "yaml", toml: "toml", ini: "ini", cfg: "ini", sh: "bash", bash: "bash",
  zsh: "bash", rs: "rust", go: "go", java: "java", kt: "kotlin", c: "c", h: "c", cc: "cpp", cpp: "cpp", hpp: "cpp",
  cu: "cpp", cs: "csharp", rb: "ruby", php: "php", swift: "swift", r: "r", jl: "julia", lua: "lua", sql: "sql",
  html: "html", htm: "html", css: "css", scss: "scss", xml: "xml", svg: "xml", dockerfile: "dockerfile",
  makefile: "make", mk: "make", tex: "latex", proto: "proto", vue: "vue", svelte: "svelte", scala: "scala",
  dart: "dart", ex: "elixir", exs: "elixir", hs: "haskell", ml: "ocaml", zig: "zig", nix: "nix", tf: "hcl",
  graphql: "graphql", gql: "graphql", csv: "csv", diff: "diff", patch: "diff", bat: "bat", ps1: "powershell",
};

const BY_NAME: Record<string, string> = {
  dockerfile: "dockerfile", makefile: "make", "cmakelists.txt": "cmake", ".gitignore": "ini", ".env": "dotenv",
  "requirements.txt": "pip-requirements", gemfile: "ruby", "pyproject.toml": "toml", "cargo.toml": "toml",
};

export function languageFor(filename: string): string | null {
  const name = filename.split("/").pop()!.toLowerCase();
  const lang = BY_NAME[name] ?? BY_EXT[name.includes(".") ? name.split(".").pop()! : name];
  return lang && lang in bundledLanguages ? lang : null;
}

const highlighter = () => getSingletonHighlighter({ themes: [THEME], langs: [] });

/** `<pre class="shiki">…` with one `<span class="line">` per line, or null when it shouldn't be highlighted. */
export async function highlight(code: string, filename: string): Promise<string | null> {
  const lang = languageFor(filename);
  if (!lang || code.length > MAX_CHARS) return null;
  try {
    const h = await highlighter();
    if (!h.getLoadedLanguages().includes(lang)) await h.loadLanguage(lang as BundledLanguage);
    return h.codeToHtml(code, { lang: lang as BundledLanguage, theme: THEME });
  } catch {
    return null;
  }
}

/** Highlighted HTML for each line of a snippet (used for diff lines), or null. */
export async function highlightLines(lines: string[], filename: string): Promise<string[] | null> {
  const lang = languageFor(filename);
  const code = lines.join("\n");
  if (!lang || code.length > MAX_CHARS) return null;
  try {
    const h = await highlighter();
    if (!h.getLoadedLanguages().includes(lang)) await h.loadLanguage(lang as BundledLanguage);
    const tokens = h.codeToTokens(code, { lang: lang as BundledLanguage, theme: THEME }).tokens;
    return tokens.map((line) =>
      line.map((t) => `<span style="color:${t.color ?? "inherit"}">${escapeHtml(t.content)}</span>`).join(""),
    );
  } catch {
    return null;
  }
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
