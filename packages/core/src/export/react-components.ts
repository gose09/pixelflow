/**
 * Linked components → real React components for the Next.js export.
 *
 * Each project component becomes `components/<Name>.tsx`:
 * - content (texts, links, images…) becomes typed props whose defaults are the
 *   master's values;
 * - variants become a `variant` prop that switches the Tailwind classes;
 * - every instance in a page is written `<Name prop="…" variant="…" />`, with
 *   only the props that differ from the master.
 */
import { attrValue, collectIcons, iconImportLine, jsxString, renderNode, type CodegenOptions } from "../codegen/jsx";
import { ATTRS, COMMON_ATTRS, TEXT_OR_CHILDREN_TYPES, TEXT_TYPES } from "../codegen/elements";
import type { CustomComponent, Page, Project, SFNode } from "../model/schema";
import { collectSubtree } from "../model/tree";
import { sanitizeUrl, toComponentName } from "../security/sanitize";
import { nodeClasses } from "../tailwind/node-classes";

/** Props that are content (owned by each instance) and worth exposing. */
const CONTENT_PROPS = new Set(["text", "href", "src", "alt", "poster", "placeholder", "action", "title", "ariaLabel"]);
const URL_PROPS = new Set(["href", "src", "poster", "action"]);
const RESERVED = new Set([
  "variant", "children", "key", "ref", "className", "style", "default", "class", "function", "return", "new", "delete",
  "this", "var", "let", "const", "if", "else", "for", "while", "do", "switch", "case", "break", "continue", "in", "of",
  "typeof", "instanceof", "void", "with", "yield", "await", "import", "export", "extends", "super", "true", "false", "null",
]);

export interface ComponentProp {
  /** Master node id. */
  nodeId: string;
  /** Model prop key (text, href…). */
  key: string;
  /** Name of the React prop. */
  name: string;
  /** Default value (the master's), already sanitized for URLs. */
  defaultValue: string;
}

export interface ComponentApi {
  componentId: string;
  name: string;
  props: ComponentProp[];
  /** variantId → value of the `variant` prop. "default" is the master. */
  variants: Map<string, string>;
}

function propValue(key: string, value: string | undefined): string {
  if (value === undefined) return "";
  return URL_PROPS.has(key) ? sanitizeUrl(value) : value;
}

function camel(input: string, fallback: string): string {
  const pascal = toComponentName(input, fallback);
  return pascal[0]!.toLowerCase() + pascal.slice(1);
}

function exposableKeys(node: SFNode): string[] {
  const keys: string[] = [];
  if (TEXT_TYPES.has(node.type) || (TEXT_OR_CHILDREN_TYPES.has(node.type) && node.props.text !== undefined)) keys.push("text");
  for (const spec of [...(ATTRS[node.type] ?? []), ...COMMON_ATTRS]) if (CONTENT_PROPS.has(spec.prop)) keys.push(spec.prop);
  return keys;
}

function propName(node: SFNode, key: string): string {
  const base = camel(node.name ?? "", node.type);
  if (key === "text") return TEXT_TYPES.has(node.type) ? base : `${base}Label`;
  return `${base}${key[0]!.toUpperCase()}${key.slice(1)}`;
}

/** Master node id → matching node of an instance subtree. */
function instanceNodes(page: Page, rootId: string): Map<string, SFNode> {
  const map = new Map<string, SFNode>();
  for (const id of collectSubtree(page.nodes, rootId)) {
    const n = page.nodes[id];
    if (n?.editor.master && !map.has(n.editor.master)) map.set(n.editor.master, n);
  }
  return map;
}

function variantKey(name: string, used: Set<string>): string {
  const base = name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "variante";
  let key = base === "default" ? "variante" : base;
  for (let i = 2; used.has(key); i++) key = `${base}-${i}`;
  used.add(key);
  return key;
}

/** Public API (name, props, variants) of every project component. */
export function componentApis(project: Project, reservedNames: Set<string>): Map<string, ComponentApi> {
  const apis = new Map<string, ComponentApi>();
  const usedNames = new Set(reservedNames);
  const instances = project.pages.flatMap((p) =>
    collectSubtree(p.nodes, p.rootId).filter((id) => p.nodes[id]?.instance).map((id) => ({ page: p, rootId: id })),
  );
  for (const component of project.components) {
    let name = toComponentName(component.name, "Composant");
    for (let i = 2; usedNames.has(name); i++) name = `${toComponentName(component.name, "Composant")}${i}`;
    usedNames.add(name);

    const mine = instances.filter(({ page, rootId }) => page.nodes[rootId]!.instance!.componentId === component.id);
    const maps = mine.map(({ page, rootId }) => instanceNodes(page, rootId));
    const props: ComponentProp[] = [];
    const propNames = new Set<string>();
    for (const id of collectSubtree(component.nodes, component.rootId)) {
      const m = component.nodes[id];
      if (!m) continue;
      for (const key of exposableKeys(m)) {
        const def = propValue(key, m.props[key]);
        const varies = maps.some((map) => propValue(key, map.get(id)?.props[key]) !== def);
        if (!def && !varies) continue;
        let base = propName(m, key);
        if (RESERVED.has(base)) base = `${base}Value`;
        let pn = base;
        for (let i = 2; propNames.has(pn); i++) pn = `${base}${i}`;
        propNames.add(pn);
        props.push({ nodeId: id, key, name: pn, defaultValue: def });
      }
    }
    const used = new Set(["default"]);
    const variants = new Map(component.variants.map((v) => [v.id, variantKey(v.name, used)] as const));
    apis.set(component.id, { componentId: component.id, name, props, variants });
  }
  return apis;
}

/** Classes of a node per variant key ("default" first), or null when no variant changes them. */
export function variantClassLists(project: Pick<Project, "breakpoints">, component: CustomComponent, api: ComponentApi, node: SFNode): [string, string][] | null {
  const base = nodeClasses(node, project.breakpoints).join(" ");
  const entries: [string, string][] = [["default", base]];
  for (const v of component.variants) {
    const patch = v.styles[node.id];
    const patched = patch ? { ...node, style: { ...node.style, ...patch.style }, hover: { ...node.hover, ...patch.hover } } : node;
    entries.push([api.variants.get(v.id)!, nodeClasses(patched, project.breakpoints).join(" ")]);
  }
  return entries.every(([, c]) => c === base) ? null : entries;
}

/** Source of `components/<Name>.tsx` for a linked component. */
export function componentFile(project: Project, component: CustomComponent, api: ComponentApi): string {
  const byNode = new Map<string, ComponentProp>(api.props.map((p) => [`${p.nodeId}:${p.key}`, p]));
  const hasVariants = api.variants.size > 0;
  const opts: CodegenOptions = {
    breakpoints: project.breakpoints,
    propExpr: (nodeId, key) => {
      const p = byNode.get(`${nodeId}:${key}`);
      if (!p) return undefined;
      return p.defaultValue === "" && key !== "text" ? `${p.name} || undefined` : p.name;
    },
    classExpr: hasVariants
      ? (node) => {
          const entries = variantClassLists(project, component, api, node);
          return entries ? `{ ${entries.map(([k, c]) => `${jsxString(k)}: ${jsxString(c)}`).join(", ")} }[variant]` : undefined;
        }
      : undefined,
  };
  const icons = iconImportLine(collectIcons(component.nodes, component.rootId));
  const fields = [
    ...api.props.map((p) => `  ${p.name}?: string;`),
    ...(hasVariants ? [`  variant?: ${["default", ...api.variants.values()].map((k) => jsxString(k)).join(" | ")};`] : []),
  ];
  const params = [
    ...api.props.map((p) => `${p.name} = ${jsxString(p.defaultValue)}`),
    ...(hasVariants ? [`variant = "default"`] : []),
  ];
  const signature = fields.length ? `{ ${params.join(", ")} }: ${api.name}Props` : "";
  return [
    ...(icons ? [icons, ""] : []),
    ...(fields.length ? [`export interface ${api.name}Props {`, ...fields, `}`, ``] : []),
    `/** Composant « ${component.name.replace(/\*\//g, "")} » exporté depuis StudioFlow. */`,
    `export default function ${api.name}(${signature}) {`,
    `  return (`,
    renderNode(component.nodes, component.rootId, 2, opts),
    `  );`,
    `}`,
    ``,
  ].join("\n");
}

export interface InstanceRefs {
  refs: Map<string, string>;
  props: Map<string, string[]>;
}

/** Every instance of a page: component name + the prop values that differ from the master (raw strings). */
export function instanceValues(page: Page, apis: Map<string, ComponentApi>): Map<string, { name: string; attrs: [string, string][] }> {
  const out = new Map<string, { name: string; attrs: [string, string][] }>();
  for (const id of collectSubtree(page.nodes, page.rootId)) {
    const inst = page.nodes[id]?.instance;
    const api = inst && apis.get(inst.componentId);
    if (!inst || !api) continue;
    const map = instanceNodes(page, id);
    const attrs: [string, string][] = [];
    for (const p of api.props) {
      const value = propValue(p.key, map.get(p.nodeId)?.props[p.key]);
      if (value !== p.defaultValue) attrs.push([p.name, value]);
    }
    const variant = inst.variantId && api.variants.get(inst.variantId);
    if (variant) attrs.push(["variant", variant]);
    out.set(id, { name: api.name, attrs });
  }
  return out;
}

/** Every instance of a page rendered as `<Name … />` with the props that differ from the master. */
export function instanceRefs(page: Page, apis: Map<string, ComponentApi>): InstanceRefs {
  const refs = new Map<string, string>();
  const props = new Map<string, string[]>();
  for (const [id, { name, attrs }] of instanceValues(page, apis)) {
    refs.set(id, name);
    props.set(id, attrs.map(([k, v]) => (k === "variant" ? `variant=${jsxString(v)}` : `${k}=${attrValue(v)}`)));
  }
  return { refs, props };
}

/** Component names actually rendered from `rootId` (references stop the walk). */
export function usedRefs(nodes: Record<string, SFNode>, rootId: string, refs: Map<string, string>, skipRoot = false): string[] {
  const names = new Set<string>();
  const walk = (id: string, isRoot: boolean) => {
    const ref = refs.get(id);
    if (ref && !(isRoot && skipRoot)) {
      names.add(ref);
      return;
    }
    nodes[id]?.children.forEach((c) => walk(c, false));
  };
  walk(rootId, true);
  return [...names].sort();
}
