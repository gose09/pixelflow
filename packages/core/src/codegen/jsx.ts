/**
 * Document model -> React/Tailwind TSX. Pure and deterministic: the same
 * model always produces byte-identical code (stable diffs, reliable sync).
 */
import type { Breakpoint, Page, Project, SFNode } from "../model/schema";
import { sanitizeUrl, toComponentName } from "../security/sanitize";
import { nodeClasses } from "../tailwind/node-classes";
import { ATTRS, COMMON_ATTRS, TEXT_OR_CHILDREN_TYPES, TEXT_TYPES, VOID_TYPES, elementTag } from "./elements";

export interface CodegenOptions {
  breakpoints: Breakpoint[];
  /** Map an absolute node id to a component name: rendered as <Name /> instead of inline JSX. */
  componentRefs?: Map<string, string>;
  /** Attributes passed at a component reference (linked component props): <Name a="…" />. */
  componentProps?: Map<string, string[]>;
  /** Inside a generated component: JS expression replacing a content prop (text, href…) of a node. */
  propExpr?: (nodeId: string, prop: string) => string | undefined;
  /** Inside a generated component: JS expression replacing a node's static className (variants). */
  classExpr?: (node: SFNode) => string | undefined;
  /** Rewrites asset URLs (e.g. for the preview). Export keeps /assets/... paths. */
  resolveAssetUrl?: (src: string) => string;
}

const INDENT = "  ";

export function jsxString(value: string): string {
  return JSON.stringify(value);
}

export function attrValue(value: string): string {
  return /["\\\n{}]/.test(value) ? `{${jsxString(value)}}` : `"${value}"`;
}

/** JSX text when safe, otherwise a string expression. */
export function jsxText(text: string): string {
  if (text === "") return "";
  const unsafe = /[{}<>\n]/.test(text) || text !== text.trim() || /\s{2,}/.test(text);
  return unsafe ? `{${jsxString(text)}}` : text;
}

function renderAttrs(node: SFNode, opts: CodegenOptions): string[] {
  const attrs: string[] = [];
  for (const spec of [...COMMON_ATTRS, ...(ATTRS[node.type] ?? [])]) {
    const expr = opts.propExpr?.(node.id, spec.prop);
    if (expr) {
      attrs.push(`${spec.attr}={${expr}}`);
      continue;
    }
    const value = node.props[spec.prop];
    if (value === undefined || value === "") continue;
    if (spec.kind === "boolean") {
      if (value === "true") attrs.push(spec.attr);
    } else if (spec.kind === "number") {
      if (/^\d+$/.test(value)) attrs.push(`${spec.attr}={${value}}`);
    } else if (spec.kind === "url") {
      attrs.push(`${spec.attr}=${attrValue(opts.resolveAssetUrl ? opts.resolveAssetUrl(sanitizeUrl(value)) : sanitizeUrl(value))}`);
    } else {
      attrs.push(`${spec.attr}=${attrValue(value)}`);
    }
  }
  if (node.type === "link" && node.props.target === "_blank") attrs.push(`rel="noopener noreferrer"`);
  if (node.type === "button" && !node.props.buttonType) attrs.push(`type="button"`);
  if (node.type === "image" && node.props.alt === undefined) attrs.push(`alt=""`);
  if (node.type === "icon" || node.type === "spacer") attrs.push(`aria-hidden="true"`);
  const classExpr = opts.classExpr?.(node);
  const classes = nodeClasses(node, opts.breakpoints);
  if (classExpr) attrs.unshift(`className={${classExpr}}`);
  else if (classes.length) attrs.unshift(`className="${classes.join(" ")}"`);
  return attrs;
}

export function renderNode(nodes: Record<string, SFNode>, id: string, depth: number, opts: CodegenOptions): string {
  const node = nodes[id];
  if (!node) return "";
  const pad = INDENT.repeat(depth);
  const ref = opts.componentRefs?.get(id);
  if (ref) {
    const props = opts.componentProps?.get(id) ?? [];
    return `${pad}<${[ref, ...props].join(" ")} />`;
  }

  const tag = elementTag(node);
  const attrs = renderAttrs(node, opts);
  const open = attrs.length ? `<${tag} ${attrs.join(" ")}` : `<${tag}`;

  if (VOID_TYPES.has(node.type)) return `${pad}${open} />`;

  const text =
    TEXT_TYPES.has(node.type) || (TEXT_OR_CHILDREN_TYPES.has(node.type) && node.props.text !== undefined) ? node.props.text ?? "" : null;
  if (text !== null) {
    const textExpr = opts.propExpr?.(node.id, "text");
    const body = textExpr ? `{${textExpr}}` : jsxText(text);
    const inline = `${pad}${open}>${body}</${tag}>`;
    if (inline.length <= 110 || !body) return inline;
    return `${pad}${open}>\n${pad}${INDENT}${body}\n${pad}</${tag}>`;
  }
  if (node.children.length === 0) return `${pad}${open}></${tag}>`;
  const children = node.children.map((c) => {
    const child = nodes[c];
    const rendered = renderNode(nodes, c, depth + 1, opts);
    // Layer names survive the code round-trip as a JSX comment right before the element.
    return child?.name && rendered && !opts.componentRefs?.has(c)
      ? `${pad}${INDENT}{/* ${child.name.replace(/\*\//g, "")} */}\n${rendered}`
      : rendered;
  }).filter(Boolean);
  return `${pad}${open}>\n${children.join("\n")}\n${pad}</${tag}>`;
}

export function collectIcons(nodes: Record<string, SFNode>, rootId: string, skip?: Map<string, string>): string[] {
  const icons = new Set<string>();
  const walk = (id: string) => {
    if (skip?.has(id)) return;
    const n = nodes[id];
    if (!n) return;
    if (n.type === "icon" && n.props.icon) icons.add(n.props.icon);
    n.children.forEach(walk);
  };
  walk(rootId);
  return [...icons].sort();
}

export function pageComponentName(page: Pick<Page, "name">): string {
  const base = toComponentName(page.name, "Page");
  return base.endsWith("Page") ? base : `${base}Page`;
}

export function iconImportLine(icons: string[]): string | null {
  return icons.length ? `import { ${icons.join(", ")} } from "lucide-react";` : null;
}

/** The code shown in the editor's code view: one self-contained page component. */
export function generatePageCode(project: Pick<Project, "breakpoints">, page: Page): string {
  if (page.codeOverride) return page.codeOverride.code;
  const opts: CodegenOptions = { breakpoints: project.breakpoints };
  const imports = iconImportLine(collectIcons(page.nodes, page.rootId));
  const body = renderNode(page.nodes, page.rootId, 2, opts);
  return [
    ...(imports ? [imports, ""] : []),
    `export default function ${pageComponentName(page)}() {`,
    `  return (`,
    body,
    `  );`,
    `}`,
    ``,
  ].join("\n");
}
