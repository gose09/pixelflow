/**
 * Components as separate files for Vue, Svelte and Astro (same rules as the
 * React export): linked components become files with content props and a
 * `variant` prop; named top-level blocks of a page (Navbar, Hero…) become
 * components without props. Identical blocks across pages share one file.
 */
import { componentApis, instanceValues, usedRefs, variantClassLists, type ComponentApi } from "../export/react-components";
import type { CustomComponent, Page, Project, SFNode } from "../model/schema";
import { collectSubtree } from "../model/tree";
import { toComponentName } from "../security/sanitize";
import { nodeClasses } from "../tailwind/node-classes";
import { createClassNamer } from "./css";
import { pageComponentName } from "./jsx";
import { renderMarkup, type MarkupOptions } from "./markup";

export type FrameworkDialect = "vue" | "svelte" | "astro" | "solid";

const EXT: Record<FrameworkDialect, string> = { vue: "vue", svelte: "svelte", astro: "astro", solid: "jsx" };
const DIR: Record<FrameworkDialect, string> = { vue: "src/components", svelte: "src/lib/components", astro: "src/components", solid: "src/components" };

export function componentPath(dialect: FrameworkDialect, name: string): string {
  return `${DIR[dialect]}/${name}.${EXT[dialect]}`;
}

/** Import specifier of a component, from a page (`depth` = folders between src/pages and the page file) or from another component. */
export function componentImport(dialect: FrameworkDialect, name: string, from: { page: true; depth: number } | { page: false }): string {
  if (dialect === "svelte") return `$lib/components/${name}.svelte`;
  if (!from.page) return `./${name}.${EXT[dialect]}`;
  if (dialect === "vue" || dialect === "solid") return `../components/${name}.${EXT[dialect]}`;
  return `${"../".repeat(from.depth + 1)}components/${name}.astro`;
}

/** A JS string literal safe inside a <script> element. */
const lit = (s: string) => JSON.stringify(s).replace(/</g, "\\u003c");

interface PageRefs {
  refs: Map<string, string>;
  attrs: Map<string, [string, string][]>;
}

export interface FrameworkComponents {
  /** path → source of every component file. */
  files: Map<string, string>;
  /** Per page id: which nodes render as which component. */
  pages: Map<string, PageRefs>;
}

type P = Pick<Project, "breakpoints" | "pages" | "components">;

function scriptBlock(dialect: FrameworkDialect, lines: string[]): string[] {
  if (!lines.length) return [];
  if (dialect === "astro") return ["---", ...lines, "---", ""];
  const open = dialect === "vue" ? "<script setup>" : "<script>";
  const indent = dialect === "svelte" ? "  " : "";
  return [open, ...lines.map((l) => (l ? indent + l : l)), "</script>", ""];
}

/** A Solid component module (JSX). */
function solidModule(imports: string[], decls: string[], name: string, params: string, setup: string[], markup: string): string {
  return [
    ...(imports.length ? [...imports, ""] : []),
    ...(decls.length ? [...decls, ""] : []),
    `export default function ${name}(${params}) {`,
    ...setup.map((l) => `  ${l}`),
    `  return (`,
    markup,
    `  );`,
    `}`,
    ``,
  ].join("\n");
}

function body(dialect: FrameworkDialect, markup: string): string[] {
  return dialect === "vue" ? ["<template>", markup, "</template>", ""] : [markup, ""];
}

/** Source of a linked component file. */
function linkedFile(project: P, component: CustomComponent, api: ComponentApi, dialect: FrameworkDialect, classOf: MarkupOptions["classOf"]): string {
  const byNode = new Map(api.props.map((p) => [`${p.nodeId}:${p.key}`, p]));
  const hasVariants = api.variants.size > 0;
  // Variant class lists live in the script (`variantClasses.title[variant]`), readable and scanned by Tailwind.
  const namer = createClassNamer("camel");
  const variantClasses: [string, [string, string][]][] = [];
  const classKey = new Map<string, string>();
  if (hasVariants) {
    for (const id of collectSubtree(component.nodes, component.rootId)) {
      const n = component.nodes[id];
      const entries = n && variantClassLists(project, component, api, n);
      if (!n || !entries) continue;
      const key = namer(n);
      variantClasses.push([key, entries]);
      classKey.set(id, key);
    }
  }
  const ref = (name: string) => (dialect === "solid" ? `p.${name}` : name);
  const markup = renderMarkup(component.nodes, component.rootId, dialect === "vue" ? 1 : dialect === "solid" ? 2 : 0, {
    dialect,
    classOf,
    propExpr: (nodeId, key) => {
      const p = byNode.get(`${nodeId}:${key}`);
      if (!p) return undefined;
      return p.defaultValue === "" && key !== "text" ? `${ref(p.name)} || undefined` : ref(p.name);
    },
    classExpr: (n) => (classKey.has(n.id) ? `variantClasses.${classKey.get(n.id)}[${ref("variant")}]` : undefined),
  });
  const variantKeys = ["default", ...api.variants.values()];
  const classesDecl = variantClasses.length
    ? [
        "const variantClasses = {",
        ...variantClasses.map(([k, entries]) => `  ${k}: { ${entries.map(([v, c]) => `${lit(v)}: ${lit(c)}`).join(", ")} },`),
        "};",
      ]
    : [];
  const header = `// Composant « ${component.name.replace(/\*\//g, "")} » exporté depuis StudioFlow.`;
  if (dialect === "solid") {
    const defaults = [...api.props.map((p) => `${p.name}: ${lit(p.defaultValue)}`), ...(hasVariants ? [`variant: "default"`] : [])];
    const withProps = defaults.length > 0;
    return solidModule(
      withProps ? [`import { mergeProps } from "solid-js";`] : [],
      [header, ...classesDecl],
      api.name,
      withProps ? "props" : "",
      withProps ? [`const p = mergeProps({ ${defaults.join(", ")} }, props);${hasVariants ? ` // variant : ${variantKeys.join(" | ")}` : ""}`] : [],
      markup,
    );
  }
  let script: string[] = [];
  if (dialect === "vue") {
    const props = [
      ...api.props.map((p) => `  ${p.name}: { type: String, default: ${lit(p.defaultValue)} },`),
      ...(hasVariants ? [`  variant: { type: String, default: "default" }, // ${variantKeys.join(" | ")}`] : []),
    ];
    script = [header, ...(props.length ? ["defineProps({", ...props, "});"] : []), ...(classesDecl.length ? ["", ...classesDecl] : [])];
  } else {
    const params = [...api.props.map((p) => `${p.name} = ${lit(p.defaultValue)}`), ...(hasVariants ? [`variant = "default"`] : [])];
    if (dialect === "svelte") {
      script = [header, ...(params.length ? [`let { ${params.join(", ")} } = $props();`] : []), ...(classesDecl.length ? ["", ...classesDecl] : [])];
    } else {
      const fields = [...api.props.map((p) => `  ${p.name}?: string;`), ...(hasVariants ? [`  variant?: ${variantKeys.map(lit).join(" | ")};`] : [])];
      script = [
        header,
        ...(fields.length ? ["interface Props {", ...fields, "}", "", `const { ${params.join(", ")} } = Astro.props;`] : []),
        ...(classesDecl.length ? ["", ...classesDecl] : []),
      ];
    }
  }
  return [...scriptBlock(dialect, script), ...body(dialect, markup)].join("\n");
}

/** Source of a section component (no props), importing the linked components it contains. */
function sectionFile(page: Page, rootId: string, refs: PageRefs, dialect: FrameworkDialect, classOf: MarkupOptions["classOf"], name: string): string {
  const imports = usedRefs(page.nodes, rootId, refs.refs).map((n) => `import ${n} from ${lit(componentImport(dialect, n, { page: false }))};`);
  const markup = renderMarkup(page.nodes, rootId, dialect === "vue" ? 1 : dialect === "solid" ? 2 : 0, {
    dialect, classOf, componentRefs: refs.refs, componentAttrs: refs.attrs,
  });
  if (dialect === "solid") return solidModule(imports, [], name, "", [], markup);
  return [...scriptBlock(dialect, imports), ...body(dialect, markup)].join("\n");
}

/** Component files of a project and, per page, the nodes they replace. */
export function frameworkComponents(project: P, dialect: FrameworkDialect): FrameworkComponents {
  const classOf = (n: SFNode) => nodeClasses(n, project.breakpoints).join(" ") || null;
  const pageNames = new Set(project.pages.map((p) => pageComponentName(p)));
  const apis = componentApis(project as Project, pageNames);
  const reserved = new Set([...pageNames, ...[...apis.values()].map((a) => a.name)]);
  const files = new Map<string, string>();
  const pages = new Map<string, PageRefs>();
  for (const component of project.components) {
    const api = apis.get(component.id)!;
    files.set(componentPath(dialect, api.name), linkedFile(project, component, api, dialect, classOf));
  }
  const sections = new Map<string, { cmp: string; code: string }>(); // name → source (cmp: written under the base name)
  for (const page of project.pages) {
    if (page.codeOverride) continue;
    const linked: PageRefs = { refs: new Map(), attrs: new Map() };
    for (const [id, v] of instanceValues(page, apis)) {
      linked.refs.set(id, v.name);
      linked.attrs.set(id, v.attrs);
    }
    const refs: PageRefs = { refs: new Map(linked.refs), attrs: new Map(linked.attrs) };
    const root = page.nodes[page.rootId];
    for (const childId of root?.children ?? []) {
      const child = page.nodes[childId];
      if (!child?.name || linked.refs.has(childId)) continue;
      const base = toComponentName(child.name, "Section");
      if (base === pageComponentName(page)) continue;
      // The name is part of a Solid module: compare sources written under the base name.
      const code = sectionFile(page, childId, linked, dialect, classOf, base);
      let name = base;
      for (let i = 2; reserved.has(name) || (sections.has(name) && sections.get(name)!.cmp !== code); i++) name = `${base}${i}`;
      if (!sections.has(name)) sections.set(name, { cmp: code, code: name === base ? code : sectionFile(page, childId, linked, dialect, classOf, name) });
      refs.refs.set(childId, name);
    }
    pages.set(page.id, refs);
  }
  for (const [name, { code }] of sections) files.set(componentPath(dialect, name), code);
  return { files, pages };
}

/** Component files used (directly or not) by one page. */
export function pageComponentFiles(fc: FrameworkComponents, page: Page, dialect: FrameworkDialect): [string, string][] {
  const refs = fc.pages.get(page.id);
  if (!refs) return [];
  const seen = new Set<string>();
  const visit = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const code = fc.files.get(componentPath(dialect, name)) ?? "";
    for (const m of code.matchAll(/^\s*import (\w+) from /gm)) visit(m[1]!);
  };
  usedRefs(page.nodes, page.rootId, refs.refs).forEach(visit);
  return [...seen].sort().map((n) => [componentPath(dialect, n), fc.files.get(componentPath(dialect, n))!] as [string, string]);
}
