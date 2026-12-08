/**
 * Small, safe Markdown for profile READMEs: headings, paragraphs, lists, quotes, fenced code,
 * rules, **bold**, *italic*, `code` and [links](https://…). Never renders raw HTML.
 */
import { Fragment, type ReactNode } from "react";

const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|_[^_\s][^_]*_|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;

function safeHref(href: string) {
  return /^(https?:|mailto:|\/(?!\/)|#)/i.test(href) ? href : null;
}

function inline(text: string, key: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const k = `${key}-${i}`;
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={k} className="font-semibold text-fg">{inline(part.slice(2, -2), k)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return <code key={k} className="rounded bg-fg/10 px-1.5 py-0.5 font-mono text-[0.85em] text-gold-200">{part.slice(1, -1)}</code>;
    if ((part[0] === "*" || part[0] === "_") && part.endsWith(part[0]) && part.length > 2) return <em key={k}>{inline(part.slice(1, -1), k)}</em>;
    const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (link) {
      const href = safeHref(link[2]);
      return href ? (
        <a key={k} href={href} rel="noopener nofollow ugc" className="text-brand-hover underline-offset-2 hover:underline">
          {inline(link[1], k)}
        </a>
      ) : (
        <Fragment key={k}>{link[1]}</Fragment>
      );
    }
    return <Fragment key={k}>{part}</Fragment>;
  });
}

export default function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${i}`;
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.startsWith("```")) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) body.push(lines[i++]);
      i++;
      out.push(
        <pre key={key} className="overflow-x-auto rounded-lg border border-line bg-ink p-3 font-mono text-[13px] text-soft">
          <code>{body.join("\n")}</code>
        </pre>,
      );
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const cls = ["display text-2xl", "display text-xl", "text-lg font-semibold", "text-base font-semibold", "text-sm font-semibold", "text-sm font-semibold text-muted"][level - 1];
      const Tag = `h${Math.min(level + 1, 6)}` as "h2";
      out.push(<Tag key={key} className={`${cls} text-fg ${level <= 2 ? "border-b border-line pb-2" : ""}`}>{inline(h[2], key)}</Tag>);
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      out.push(<hr key={key} className="border-line" />);
      i++;
      continue;
    }
    if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*+]|\d+\.)\s+/, ""));
      const List = ordered ? "ol" : "ul";
      out.push(
        <List key={key} className={`space-y-1 ps-6 ${ordered ? "list-decimal" : "list-disc"} marker:text-muted`}>
          {items.map((t, j) => (
            <li key={j}>{inline(t, `${key}-${j}`)}</li>
          ))}
        </List>,
      );
      continue;
    }
    if (line.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) quote.push(lines[i++].replace(/^>\s?/, ""));
      out.push(
        <blockquote key={key} className="border-s-2 border-line-strong ps-4 text-muted">
          {inline(quote.join(" "), key)}
        </blockquote>,
      );
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|>|\s*([-*+]|\d+\.)\s+)/.test(lines[i])) para.push(lines[i++]);
    out.push(<p key={key}>{inline(para.join(" "), key)}</p>);
  }
  return <div className="space-y-4 text-sm leading-relaxed text-soft">{out}</div>;
}
