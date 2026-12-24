import { marked } from "marked";
import katex from "katex";
import DOMPurify from "isomorphic-dompurify";

/**
 * Markdown + fórmulas ($…$, $$…$$) + cloze ({{c1::texto::dica}}), sempre sanitizado.
 * Imagens privadas usam "storage:caminho" e são resolvidas depois com URL assinada.
 */
export function renderMarkdown(src: string, cloze: "hide" | "show" = "show"): string {
  const held: string[] = [];
  const hold = (html: string) => `\u0001${held.push(html) - 1}\u0001`;
  const math = (tex: string, display: boolean) =>
    hold(katex.renderToString(tex, { displayMode: display, throwOnError: false, trust: false }));
  let s = src.replace(/\u0001/g, "")
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => math(t, true))
    .replace(/(?<![\\$\w])\$(?!\s)([^$\n]+?)(?<!\s)\$(?![\w$])/g, (_, t) => math(t, false));
  s = s.replace(/\{\{c\d+::([\s\S]+?)(?:::([\s\S]+?))?\}\}/g, (_, text, hint) =>
    hold(cloze === "hide" ? `<span class="cloze">[${escapeHtml(hint ?? "…")}]</span>` : `<mark class="cloze">${escapeHtml(text)}</mark>`));
  let html = marked.parse(s, { async: false, breaks: true, gfm: true }) as string;
  // imagens privadas: troca o esquema por um atributo inerte antes de sanitizar
  html = html.replace(/<img src="storage:([^"]+)"/g, '<img data-storage="$1"');
  for (let i = 0; i < 2; i++) html = html.replace(/\u0001(\d+)\u0001/g, (_, n) => held[Number(n)] ?? "");
  return DOMPurify.sanitize(html, { FORBID_TAGS: ["style", "form", "input"], ADD_ATTR: ["data-storage"] });
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
