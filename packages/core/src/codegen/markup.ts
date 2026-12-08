/**
 * Model → HTML-like markup for the non-JSX targets (HTML, Vue, Svelte, Astro).
 * Same tree and attributes as the JSX generator, with HTML attribute names,
 * explicit closing tags and inline SVG icons. Text and attribute values escape
 * `{` and `}` so no template language ever reads them as expressions.
 */
import type { SFNode } from "../model/schema";
import { sanitizeUrl } from "../security/sanitize";
import { ATTRS, COMMON_ATTRS, TEXT_OR_CHILDREN_TYPES, TEXT_TYPES, elementTag } from "./elements";
import { ICON_SVGS } from "./icon-svgs.generated";

export interface MarkupOptions {
  /** Value of the `class` attribute of a node, or null for none. */
  classOf: (node: SFNode) => string | null;
  /** Rewrites asset URLs (relative paths in static HTML). */
  resolveAssetUrl?: (src: string) => string;
}

const INDENT = "  ";
/** Elements without closing tag. `video` and `textarea` are not void in HTML. */
const VOID_TAGS = new Set(["img", "hr", "input", "br"]);
const HTML_ATTR: Record<string, string> = { htmlFor: "for", autoPlay: "autoplay", playsInline: "playsinline" };

export function escapeText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\{/g, "&#123;").replace(/\}/g, "&#125;");
}

export function escapeAttr(s: string): string {
  return escapeText(s).replace(/"/g, "&quot;");
}

/** Inline SVG of a curated icon (lucide), sized by its classes like the React component. */
export function iconSvg(name: string, cls: string | null): string {
  const body = ICON_SVGS[name] ?? ICON_SVGS.Star!;
  const classAttr = cls ? ` class="${escapeAttr(cls)}"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${classAttr} aria-hidden="true">${body}</svg>`;
}

function attrs(node: SFNode, opts: MarkupOptions): string[] {
  const out: string[] = [];
  const cls = opts.classOf(node);
  if (cls) out.push(`class="${escapeAttr(cls)}"`);
  for (const spec of [...COMMON_ATTRS, ...(ATTRS[node.type] ?? [])]) {
    const value = node.props[spec.prop];
    if (value === undefined || value === "") continue;
    const name = HTML_ATTR[spec.attr] ?? spec.attr;
    if (spec.kind === "boolean") {
      if (value === "true") out.push(name);
    } else if (spec.kind === "number") {
      if (/^\d+$/.test(value)) out.push(`${name}="${value}"`);
    } else if (spec.kind === "url") {
      const url = sanitizeUrl(value);
      out.push(`${name}="${escapeAttr(opts.resolveAssetUrl ? opts.resolveAssetUrl(url) : url)}"`);
    } else {
      out.push(`${name}="${escapeAttr(value)}"`);
    }
  }
  if (node.type === "link" && node.props.target === "_blank") out.push(`rel="noopener noreferrer"`);
  if (node.type === "button" && !node.props.buttonType) out.push(`type="button"`);
  if (node.type === "image" && node.props.alt === undefined) out.push(`alt=""`);
  if (node.type === "spacer") out.push(`aria-hidden="true"`);
  return out;
}

const comment = (name: string) => `<!-- ${name.replace(/--+/g, "-").replace(/[<>]/g, "")} -->`;

export function renderMarkup(nodes: Record<string, SFNode>, id: string, depth: number, opts: MarkupOptions): string {
  const node = nodes[id];
  if (!node) return "";
  const pad = INDENT.repeat(depth);
  if (node.type === "icon") return `${pad}${iconSvg(node.props.icon ?? "Star", opts.classOf(node))}`;

  const tag = elementTag(node);
  const a = attrs(node, opts);
  const open = a.length ? `<${tag} ${a.join(" ")}` : `<${tag}`;
  if (VOID_TAGS.has(tag)) return `${pad}${open} />`;

  const text =
    TEXT_TYPES.has(node.type) || (TEXT_OR_CHILDREN_TYPES.has(node.type) && node.props.text !== undefined) ? node.props.text ?? "" : null;
  if (text !== null) {
    const body = escapeText(text);
    const inline = `${pad}${open}>${body}</${tag}>`;
    if (inline.length <= 110 || !body) return inline;
    return `${pad}${open}>\n${pad}${INDENT}${body}\n${pad}</${tag}>`;
  }
  if (node.children.length === 0) return `${pad}${open}></${tag}>`;
  const children = node.children.map((c) => {
    const child = nodes[c];
    const rendered = renderMarkup(nodes, c, depth + 1, opts);
    return child?.name && rendered ? `${pad}${INDENT}${comment(child.name)}\n${rendered}` : rendered;
  }).filter(Boolean);
  return `${pad}${open}>\n${children.join("\n")}\n${pad}</${tag}>`;
}
