/**
 * Code -> Design. Parses a page component written in the supported TSX subset
 * (docs/SUPPORTED_SYNTAX.md) into an intermediate representation, then into
 * document nodes reconciled with the existing tree.
 *
 * The parser never executes code. Anything outside the subset yields
 * `status: "unsupported"` with precise diagnostics so the caller can preserve
 * the user's code instead of losing it.
 */
import { parse } from "@babel/parser";
import type * as t from "@babel/types";
import { ATTRS, COMMON_ATTRS, TEXT_OR_CHILDREN_TYPES, TEXT_TYPES, VOID_TYPES } from "../codegen/elements";
import { ICON_SET } from "../codegen/icons";
import { newId } from "../model/ids";
import type { Breakpoint, NodeType, SFNode } from "../model/schema";
import { CONTAINER_TAGS, TEXT_TAGS } from "../model/schema";
import { isSafeUrl } from "../security/sanitize";
import { parseClassList } from "../tailwind/node-classes";
import type { ThemeContext } from "../tailwind/values";

export interface Diagnostic {
  severity: "error" | "warning" | "info";
  message: string;
  line: number;
  column: number;
}

/** Intermediate representation of one JSX element. */
export interface IRElement {
  tag: string;
  attrs: Record<string, string | true>;
  text?: string;
  children: IRElement[];
  /** From a `{/* Name *\/}` comment right before the element. */
  name?: string;
  loc: { line: number; column: number };
}

export type ParseResult =
  | { status: "ok"; ir: IRElement; diagnostics: Diagnostic[] }
  | { status: "syntax-error"; diagnostics: Diagnostic[] }
  | { status: "unsupported"; diagnostics: Diagnostic[] };

class Unsupported extends Error {
  constructor(message: string, public node?: t.Node) {
    super(message);
  }
}

const posOf = (node?: t.Node) => ({ line: node?.loc?.start.line ?? 1, column: (node?.loc?.start.column ?? 0) + 1 });

const HTML_TAGS = new Set<string>([
  ...CONTAINER_TAGS, ...TEXT_TAGS, "h1", "h2", "h3", "h4", "h5", "h6", "button", "a", "img", "video", "hr",
  "form", "input", "textarea", "label",
]);

/** JSX whitespace semantics (same algorithm as Babel/React). */
function cleanJsxText(raw: string): string {
  const lines = raw.split(/\r\n|\n|\r/);
  let out = "";
  lines.forEach((line, i) => {
    let l = line.replace(/\t/g, " ");
    if (i !== 0) l = l.replace(/^[ ]+/, "");
    if (i !== lines.length - 1) l = l.replace(/[ ]+$/, "");
    if (l) {
      if (out && i !== 0) out += " ";
      out += l;
    }
  });
  return out;
}

function stringFromExpression(expr: t.Expression | t.JSXEmptyExpression): string | null {
  if (expr.type === "StringLiteral") return expr.value;
  if (expr.type === "NumericLiteral") return String(expr.value);
  if (expr.type === "TemplateLiteral" && expr.expressions.length === 0) return expr.quasis.map((q) => q.value.cooked ?? "").join("");
  return null;
}

function jsxName(name: t.JSXOpeningElement["name"]): string {
  if (name.type === "JSXIdentifier") return name.name;
  throw new Unsupported("Les noms d'éléments JSX composés (a.b, a:b) ne sont pas pris en charge", name);
}

function toIR(el: t.JSXElement, icons: Set<string>, pendingName?: string): IRElement {
  const tag = jsxName(el.openingElement.name);
  const isIcon = /^[A-Z]/.test(tag);
  if (isIcon && !icons.has(tag)) {
    throw new Unsupported(
      ICON_SET.has(tag)
        ? `<${tag}> doit être importé depuis "lucide-react"`
        : `Le composant personnalisé <${tag}> est hors périmètre visuel (seuls les éléments HTML et les icônes lucide prises en charge le sont)`,
      el,
    );
  }
  if (!isIcon && !HTML_TAGS.has(tag)) throw new Unsupported(`<${tag}> n'est pas un élément pris en charge`, el);

  const attrs: Record<string, string | true> = {};
  for (const a of el.openingElement.attributes) {
    if (a.type === "JSXSpreadAttribute") throw new Unsupported("Les attributs étalés ({...props}) ne sont pas pris en charge", a);
    if (a.name.type !== "JSXIdentifier") throw new Unsupported("Les attributs avec espace de noms ne sont pas pris en charge", a);
    const name = a.name.name;
    if (/^on[A-Z]/.test(name)) throw new Unsupported(`Le gestionnaire d'événement ${name} est hors périmètre visuel`, a);
    if (name === "dangerouslySetInnerHTML") throw new Unsupported("dangerouslySetInnerHTML est interdit", a);
    if (name === "style") throw new Unsupported("Les objets style en ligne ne sont pas pris en charge : utilisez des classes Tailwind", a);
    if (a.value === null || a.value === undefined) attrs[name] = true;
    else if (a.value.type === "StringLiteral") attrs[name] = a.value.value;
    else if (a.value.type === "JSXExpressionContainer") {
      const s = stringFromExpression(a.value.expression);
      if (s === null) throw new Unsupported(`La valeur dynamique de « ${name} » est hors périmètre visuel`, a);
      attrs[name] = s;
    } else throw new Unsupported(`Valeur non prise en charge pour « ${name} »`, a);
  }

  const children: IRElement[] = [];
  const textParts: { text: string; node: t.Node }[] = [];
  let name: string | undefined;
  for (const c of el.children) {
    if (c.type === "JSXText") {
      const text = cleanJsxText(c.value);
      if (text) textParts.push({ text, node: c });
      continue;
    }
    if (c.type === "JSXExpressionContainer") {
      if (c.expression.type === "JSXEmptyExpression") {
        const comment = c.expression.innerComments?.[0]?.value.trim();
        if (comment) name = comment.slice(0, 80);
        continue;
      }
      const s = stringFromExpression(c.expression);
      if (s === null) throw new Unsupported("Les expressions JSX sont hors périmètre visuel (variables, .map(), conditions…)", c);
      textParts.push({ text: s, node: c });
      continue;
    }
    if (c.type === "JSXElement") {
      if (textParts.length) {
        // Mixed content: normalize loose text runs into <span> elements.
        children.push({ tag: "span", attrs: {}, text: textParts.map((p) => p.text).join(" "), children: [], loc: posOf(textParts[0]!.node) });
        textParts.length = 0;
      }
      children.push(toIR(c, icons, name));
      name = undefined;
      continue;
    }
    if (c.type === "JSXFragment") throw new Unsupported("Les fragments <>…</> ne sont pas pris en charge dans la page", c);
    throw new Unsupported("Enfant JSX non pris en charge", c);
  }
  const text = textParts.map((p) => p.text).join("");
  if (textParts.length && children.length) {
    children.push({ tag: "span", attrs: {}, text, children: [], loc: posOf(textParts[0]!.node) });
    return { tag, attrs, children, loc: posOf(el), ...(pendingName ? { name: pendingName } : {}) };
  }
  return {
    tag, attrs, children, loc: posOf(el),
    ...(textParts.length ? { text } : {}),
    ...(pendingName ? { name: pendingName } : {}),
  };
}

/** Parse a page component file into IR. */
export function parsePageCode(code: string): ParseResult {
  let file: t.File;
  try {
    file = parse(code, { sourceType: "module", plugins: ["jsx", "typescript"] });
  } catch (e) {
    const err = e as { message: string; loc?: { line: number; column: number } };
    return {
      status: "syntax-error",
      diagnostics: [{ severity: "error", message: `Erreur de syntaxe : ${err.message.replace(/\s*\(\d+:\d+\)$/, "")}`, line: err.loc?.line ?? 1, column: (err.loc?.column ?? 0) + 1 }],
    };
  }

  try {
    const icons = new Set<string>();
    let fn: t.FunctionDeclaration | null = null;
    const functions = new Map<string, t.FunctionDeclaration>();
    let defaultExportName: string | null = null;

    for (const stmt of file.program.body) {
      if (stmt.type === "ImportDeclaration") {
        if (stmt.source.value !== "lucide-react") throw new Unsupported(`Les imports depuis « ${stmt.source.value} » sont hors périmètre visuel`, stmt);
        for (const s of stmt.specifiers) {
          if (s.type !== "ImportSpecifier" || s.imported.type !== "Identifier" || s.local.name !== s.imported.name)
            throw new Unsupported("Seuls les imports d'icônes nommés et non renommés sont pris en charge", s);
          if (!ICON_SET.has(s.local.name)) throw new Unsupported(`L'icône ${s.local.name} ne fait pas partie des icônes prises en charge`, s);
          icons.add(s.local.name);
        }
      } else if (stmt.type === "ExportDefaultDeclaration" && stmt.declaration.type === "FunctionDeclaration") {
        fn = stmt.declaration;
      } else if (stmt.type === "ExportDefaultDeclaration" && stmt.declaration.type === "Identifier") {
        defaultExportName = stmt.declaration.name;
      } else if (stmt.type === "FunctionDeclaration" && stmt.id) {
        functions.set(stmt.id.name, stmt);
      } else {
        throw new Unsupported("Au niveau racine, seuls les imports d'icônes et une fonction de page exportée par défaut sont pris en charge", stmt);
      }
    }
    if (!fn && defaultExportName) fn = functions.get(defaultExportName) ?? null;
    if (!fn) throw new Unsupported("Il manque `export default function Page() { return (...) }`");
    if (functions.size > (defaultExportName ? 1 : 0)) throw new Unsupported("Les fonctions ou composants supplémentaires sont hors périmètre visuel");
    if (fn.params.length) throw new Unsupported("Le composant de page ne peut pas recevoir de props dans le périmètre visuel", fn);
    if (fn.async || fn.generator) throw new Unsupported("Les fonctions de page async ou génératrices sont hors périmètre visuel", fn);
    const body = fn.body.body;
    if (body.length !== 1 || body[0]!.type !== "ReturnStatement")
      throw new Unsupported("La fonction de page doit contenir une seule instruction `return (...)` (ni hooks, ni variables, ni logique)", body[0] ?? fn);
    const arg = (body[0] as t.ReturnStatement).argument;
    if (!arg || arg.type !== "JSXElement") throw new Unsupported("La page doit renvoyer un seul élément JSX", arg ?? body[0]);
    const ir = toIR(arg, icons);
    if (ir.tag !== "main") throw new Unsupported("L'élément racine d'une page doit être <main>", arg);
    return { status: "ok", ir, diagnostics: [] };
  } catch (e) {
    if (e instanceof Unsupported) {
      return { status: "unsupported", diagnostics: [{ severity: "error", message: e.message, ...posOf(e.node) }] };
    }
    throw e;
  }
}

// ------------------------------------------------------------- IR -> nodes

function nodeTypeFor(ir: IRElement): { type: NodeType; tag?: string } {
  const { tag } = ir;
  if (/^[A-Z]/.test(tag)) return { type: "icon" };
  if (/^h[1-6]$/.test(tag)) return { type: "heading", tag };
  switch (tag) {
    case "button": return { type: "button" };
    case "a": return { type: "link" };
    case "img": return { type: "image" };
    case "video": return { type: "video" };
    case "hr": return { type: "divider" };
    case "form": return { type: "form" };
    case "input": return { type: "input" };
    case "textarea": return { type: "textarea" };
    case "label": return { type: "label" };
  }
  const isText = (TEXT_TAGS as readonly string[]).includes(tag);
  const isContainer = (CONTAINER_TAGS as readonly string[]).includes(tag);
  if (tag === "div" && ir.attrs["aria-hidden"] !== undefined && ir.children.length === 0 && ir.text === undefined) return { type: "spacer" };
  if (isText && (!isContainer || (ir.children.length === 0 && ir.text !== undefined))) return { type: "text", tag };
  return { type: "container", tag };
}

export interface BuildContext {
  breakpoints: Breakpoint[];
  theme: ThemeContext;
  /** Previous nodes, used to keep ids, names and editor flags stable. */
  previous?: Record<string, SFNode>;
  previousRootId?: string;
}

export interface BuildResult {
  rootId: string;
  nodes: Record<string, SFNode>;
  diagnostics: Diagnostic[];
}

/** Convert IR into nodes. Throws `Unsupported` wrapped in diagnostics via `buildNodes`. */
export function buildNodes(ir: IRElement, ctx: BuildContext): BuildResult | { error: Diagnostic } {
  const nodes: Record<string, SFNode> = {};
  const diagnostics: Diagnostic[] = [];
  const used = new Set<string>();
  try {
    const rootId = build(ir, ctx.previousRootId ? ctx.previous?.[ctx.previousRootId] : undefined);
    return { rootId, nodes, diagnostics };
  } catch (e) {
    if (e instanceof Unsupported) return { error: { severity: "error", message: e.message, line: 1, column: 1 } };
    throw e;
  }

  function signature(n: SFNode | IRElement): string {
    return "type" in n ? `${n.type}:${n.props.text ?? ""}` : `${nodeTypeFor(n).type}:${n.text ?? ""}`;
  }

  function match(irChild: IRElement, candidates: SFNode[]): SFNode | undefined {
    const { type } = nodeTypeFor(irChild);
    const free = candidates.filter((c) => !used.has(c.id) && c.type === type);
    return free.find((c) => signature(c) === signature(irChild)) ?? free[0];
  }

  function build(el: IRElement, prev: SFNode | undefined): string {
    const { type, tag } = nodeTypeFor(el);
    const id = prev && prev.type === type ? prev.id : newId();
    used.add(id);
    const props: Record<string, string> = {};
    const specs = [...COMMON_ATTRS, ...(ATTRS[type] ?? [])];
    for (const [attr, value] of Object.entries(el.attrs)) {
      if (attr === "className") continue;
      if (attr === "aria-hidden" && (type === "icon" || type === "spacer")) continue;
      if (attr === "rel" && type === "link") continue;
      if (attr === "alt" && value === "" && type === "image") continue;
      if (attr === "type" && type === "button" && value === "button") continue;
      const spec = specs.find((s) => s.attr === attr);
      if (!spec) throw new Unsupported(`L'attribut « ${attr} » sur <${el.tag}> est hors périmètre visuel (ligne ${el.loc.line})`);
      if (spec.kind === "boolean") {
        if (value === true || value === "true") props[spec.prop] = "true";
        continue;
      }
      if (value === true) throw new Unsupported(`L'attribut « ${attr} » doit avoir une valeur (ligne ${el.loc.line})`);
      if (spec.kind === "url" && !isSafeUrl(value)) throw new Unsupported(`URL dangereuse ou invalide dans « ${attr} » (ligne ${el.loc.line})`);
      props[spec.prop] = value;
    }
    if (type === "icon") props.icon = el.tag;
    if (el.text !== undefined) {
      if (!(TEXT_TYPES.has(type) || TEXT_OR_CHILDREN_TYPES.has(type)))
        throw new Unsupported(`Le texte n'est pas autorisé directement dans <${el.tag}> (ligne ${el.loc.line})`);
      props.text = el.text;
    } else if (TEXT_TYPES.has(type)) {
      if (el.children.length) throw new Unsupported(`Le texte enrichi (éléments dans <${el.tag}>) est hors périmètre visuel (ligne ${el.loc.line})`);
      props.text = "";
    }
    if (VOID_TYPES.has(type) && el.children.length) throw new Unsupported(`<${el.tag}> ne peut pas avoir d'enfants (ligne ${el.loc.line})`);

    const classes = typeof el.attrs.className === "string" ? el.attrs.className.split(/\s+/).filter(Boolean) : [];
    if (el.attrs.className === true) throw new Unsupported(`className doit avoir une valeur (ligne ${el.loc.line})`);
    const parsed = parseClassList(classes, ctx.breakpoints, ctx.theme);
    for (const d of parsed.diagnostics) {
      diagnostics.push({ severity: d.severity, message: `${d.className}: ${d.message}`, ...el.loc });
    }

    const prevChildren = (prev?.children ?? []).map((c) => ctx.previous?.[c]).filter((n): n is SFNode => !!n);
    const children = el.children.map((c) => build(c, match(c, prevChildren)));
    const name = el.name ?? (prev && prev.type === type ? prev.name : undefined);

    nodes[id] = {
      id,
      type,
      ...(tag && type !== "spacer" ? { tag } : {}),
      ...(name ? { name } : {}),
      props,
      style: parsed.style,
      responsive: parsed.responsive,
      hover: parsed.hover,
      ...(parsed.animation ? { animation: parsed.animation } : {}),
      extraClasses: parsed.extraClasses,
      children,
      ...(prev && prev.type === type && prev.instance ? { instance: { ...prev.instance } } : {}),
      editor: prev && prev.type === type ? { ...prev.editor } : {},
    };
    return id;
  }
}

export { Unsupported as UnsupportedSyntaxError };
