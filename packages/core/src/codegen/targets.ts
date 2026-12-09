/**
 * Output languages. React + Tailwind is the source format (editable, synced
 * both ways); the other targets are generated one way from the same model.
 * Linked components and named sections are rendered inline outside React.
 */
import { keyframesRule, animationKeyframes, projectAnimationCss } from "../model/animations";
import { INTERACTIONS_JS, pageHasInteractions } from "../model/interactions";
import { SCENE3D_JS, pageHasScenes, threeImportMap } from "../model/scene3d";
import type { Page, Project, SFNode } from "../model/schema";
import { nodeClasses } from "../tailwind/node-classes";
import { createClassNamer, cssThemeContext, fontFacesCss, hasCss, nodeCssRules, siteCss } from "./css";
import { generatePageCode, jsxString, pageComponentName, renderNode, collectIcons, iconImportLine } from "./jsx";
import { usedRefs } from "../export/react-components";
import { escapeAttr, escapeText, renderMarkup, type MarkupOptions } from "./markup";
import { componentImport, frameworkComponents, pageComponentFiles, type FrameworkComponents, type FrameworkDialect } from "./components-markup";

export type CodeTarget = "react-tailwind" | "react-css" | "html-tailwind" | "html-css" | "vue" | "svelte" | "astro" | "solid" | "angular";
export type CodeLanguage = "tsx" | "jsx" | "ts" | "css" | "html" | "vue" | "svelte" | "astro" | "js" | "json" | "md";

export interface TargetInfo {
  id: CodeTarget;
  label: string;
  /** Short line shown under the label. */
  description: string;
  styling: "tailwind" | "css";
  /** Only the source format can be edited in the code view. */
  editable: boolean;
}

export const TARGETS: TargetInfo[] = [
  { id: "react-tailwind", label: "React + Tailwind", description: "Next.js, App Router, Tailwind CSS v4 : format source, modifiable", styling: "tailwind", editable: true },
  { id: "react-css", label: "React + CSS Modules", description: "Next.js avec des fichiers .module.css, sans Tailwind", styling: "css", editable: false },
  { id: "html-tailwind", label: "HTML + Tailwind", description: "Pages HTML statiques, Tailwind chargé par CDN, sans compilation", styling: "tailwind", editable: false },
  { id: "html-css", label: "HTML + CSS", description: "HTML et CSS purs, aucune dépendance : s'ouvre directement", styling: "css", editable: false },
  { id: "vue", label: "Vue 3", description: "Vite + Vue 3 + Vue Router + Tailwind CSS v4", styling: "tailwind", editable: false },
  { id: "svelte", label: "Svelte", description: "SvelteKit (site statique) + Svelte 5 + Tailwind CSS v4", styling: "tailwind", editable: false },
  { id: "astro", label: "Astro", description: "Astro (site statique) + Tailwind CSS v4", styling: "tailwind", editable: false },
  { id: "solid", label: "SolidJS", description: "Vite + SolidJS + Solid Router + Tailwind CSS v4", styling: "tailwind", editable: false },
  { id: "angular", label: "Angular", description: "Angular (composants autonomes, routeur) + Tailwind CSS v4", styling: "tailwind", editable: false },
];

export function targetInfo(id: CodeTarget): TargetInfo {
  return TARGETS.find((t) => t.id === id) ?? TARGETS[0]!;
}

export function isCodeTarget(v: unknown): v is CodeTarget {
  return typeof v === "string" && TARGETS.some((t) => t.id === v);
}

export interface CodeFile {
  path: string;
  language: CodeLanguage;
  code: string;
}

type P = Pick<Project, "breakpoints" | "tokens" | "assets" | "animations" | "pages" | "settings" | "name" | "components">;

/* ----------------------------------------------------------------- paths */

/** "/" → "", "/blog/post" → "blog/post". */
export function routeSlug(page: Pick<Page, "path">): string {
  return page.path.replace(/^\//, "");
}

const depthOf = (page: Pick<Page, "path">) => (routeSlug(page) ? routeSlug(page).split("/").length : 0);

/** Static HTML file of a page: index.html, about/index.html… */
export function htmlFilePath(page: Pick<Page, "path">): string {
  const s = routeSlug(page);
  return s ? `${s}/index.html` : "index.html";
}

/**
 * Static HTML: asset and internal page URLs become relative, so the site also
 * opens from the file system (double-click on index.html).
 */
export function relativeUrlResolver(project: Pick<Project, "pages">, page: Pick<Page, "path">) {
  const up = "../".repeat(depthOf(page)) || "./";
  const routes = new Set(project.pages.map((p) => p.path));
  return (url: string): string => {
    if (url.startsWith("/assets/")) return `${up}${url.slice(1)}`;
    const m = /^(\/[^?#]*)([?#].*)?$/.exec(url);
    if (m && routes.has(m[1]!)) {
      const target = m[1] === "/" ? "index.html" : `${m[1]!.slice(1)}/index.html`;
      return `${up}${target}${m[2] ?? ""}`;
    }
    return url;
  };
}

/* ------------------------------------------------------------------ CSS */

/** Every node of a page in tree order. */
function walk(nodes: Record<string, SFNode>, rootId: string): SFNode[] {
  const out: SFNode[] = [];
  const visit = (id: string) => {
    const n = nodes[id];
    if (!n) return;
    out.push(n);
    n.children.forEach(visit);
  };
  visit(rootId);
  return out;
}

/** Class names + stylesheet of one page for the plain CSS targets. */
export function pageStyles(project: P, page: Page, style: "kebab" | "camel") {
  const namer = createClassNamer(style);
  const ctx = cssThemeContext(project);
  const rules: string[] = [];
  const names = new Map<string, string>();
  for (const n of walk(page.nodes, page.rootId)) {
    if (!hasCss(n)) continue;
    const name = namer(n);
    names.set(n.id, name);
    rules.push(...nodeCssRules(n, `.${name}`, project.breakpoints, ctx));
  }
  return { names, css: rules.join("\n\n") + (rules.length ? "\n" : "") };
}

/** Keyframes used by a page (CSS Modules scope animation names: they must live in the same file). */
function pageKeyframes(project: P, page: Page): string {
  const used = new Set(walk(page.nodes, page.rootId).flatMap((n) => (n.animation ? [n.animation.preset] : [])));
  return [...used].sort().flatMap((name) => {
    const k = animationKeyframes(name, project);
    return k ? [keyframesRule(name, k)] : [];
  }).join("\n");
}

/** Tailwind v4 entry stylesheet: tokens in @theme, fonts, animation timelines. */
export function tailwindEntryCss(project: P, opts: { importTailwind: boolean; assetPrefix: string }): string {
  const theme = [
    ...Object.entries(project.tokens.colors).map(([k, v]) => `  --color-${k}: ${v};`),
    ...Object.entries(project.tokens.fonts).map(([k, v]) => `  --font-${k}: ${v};`),
  ];
  return [
    ...(opts.importTailwind ? [`@import "tailwindcss";`, ``] : []),
    `/* Tokens de design StudioFlow */`,
    `@theme {`,
    ...theme,
    `}`,
    ``,
    ...(fontFacesCss(project, opts.assetPrefix) ? [fontFacesCss(project, opts.assetPrefix), ``] : []),
    `/* Timelines des classes animate-[sf-*] */`,
    projectAnimationCss(project),
    ``,
  ].join("\n");
}

/* ----------------------------------------------------------------- head */

function seoTitle(project: P, page: Page) {
  return page.seo.title || page.name || project.name;
}

function headTags(project: P, page: Page, pad: string, resolve?: (u: string) => string): string[] {
  const { seo } = page;
  const tags = [`<title>${escapeText(seoTitle(project, page))}</title>`];
  if (seo.description) tags.push(`<meta name="description" content="${escapeAttr(seo.description)}" />`);
  if (seo.ogTitle) tags.push(`<meta property="og:title" content="${escapeAttr(seo.ogTitle)}" />`);
  if (seo.ogDescription) tags.push(`<meta property="og:description" content="${escapeAttr(seo.ogDescription)}" />`);
  if (seo.ogImage) tags.push(`<meta property="og:image" content="${escapeAttr(resolve ? resolve(seo.ogImage) : seo.ogImage)}" />`);
  return tags.map((t) => `${pad}${t}`);
}

/* ------------------------------------------------------------ renderers */

const tailwindClass = (project: P) => (n: SFNode) => nodeClasses(n, project.breakpoints).join(" ") || null;

const OVERRIDE_NOTE = "Cette page utilise du code React personnalisé : elle n'est disponible qu'en React + Tailwind.";

function markupBody(project: P, page: Page, depth: number, opts: MarkupOptions): string {
  if (page.codeOverride) return `${"  ".repeat(depth)}<!-- ${OVERRIDE_NOTE} -->`;
  return renderMarkup(page.nodes, page.rootId, depth, opts);
}

export function htmlPage(project: P, page: Page, styling: "tailwind" | "css", pageCss?: { href: string; names: Map<string, string> }): string {
  const resolve = relativeUrlResolver(project, page);
  const up = "../".repeat(depthOf(page)) || "./";
  const classOf = styling === "tailwind" ? tailwindClass(project) : (n: SFNode) => pageCss?.names.get(n.id) ?? null;
  const head = [
    `    <meta charset="utf-8" />`,
    `    <meta name="viewport" content="width=device-width, initial-scale=1" />`,
    ...headTags(project, page, "    ", resolve),
    `    <link rel="stylesheet" href="${up}styles/site.css" />`,
    ...(!page.codeOverride && pageHasInteractions(page) ? [`    <script src="${up}scripts/interactions.js" defer></script>`] : []),
    ...(!page.codeOverride && pageHasScenes(page)
      ? [`    <script type="importmap">${threeImportMap()}</script>`, `    <script type="module" src="${up}scripts/scene3d.js"></script>`]
      : []),
    ...(styling === "tailwind"
      ? [
          `    <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>`,
          `    <style type="text/tailwindcss">`,
          ...themeBlock(project).map((l) => `      ${l}`),
          `    </style>`,
        ]
      : pageCss ? [`    <link rel="stylesheet" href="${up}${pageCss.href}" />`] : []),
  ];
  return [
    `<!doctype html>`,
    `<html lang="${escapeAttr(project.settings.lang)}">`,
    `  <head>`,
    ...head,
    `  </head>`,
    `  <body${styling === "tailwind" ? ` class="antialiased"` : ""}>`,
    markupBody(project, page, 2, { classOf, resolveAssetUrl: resolve }),
    `  </body>`,
    `</html>`,
    ``,
  ].join("\n");
}

/** `@theme` block (the Tailwind browser build reads it from a text/tailwindcss style). */
function themeBlock(project: P): string[] {
  return [
    `@theme {`,
    ...Object.entries(project.tokens.colors).map(([k, v]) => `  --color-${k}: ${v};`),
    ...Object.entries(project.tokens.fonts).map(([k, v]) => `  --font-${k}: ${v};`),
    `}`,
  ];
}

/** Shared stylesheet of the static HTML targets (styles/site.css). */
export function htmlSiteCss(project: P, styling: "tailwind" | "css"): string {
  if (styling === "css") return siteCss(project, "../assets/");
  return [
    `/* Feuille de style générée par StudioFlow : polices et animations (Tailwind est chargé par CDN). */`,
    `body { -webkit-font-smoothing: antialiased; }`,
    fontFacesCss(project, "../assets/"),
    projectAnimationCss(project),
    ``,
  ].filter((s) => s !== "").join("\n\n");
}

export function cssPagePath(page: Pick<Page, "path">): string {
  return `styles/${routeSlug(page).replace(/\//g, "-") || "index"}.css`;
}

/** React + CSS Modules page (Next.js App Router). */
export function reactCssPage(project: P, page: Page): { tsx: string; css: string } {
  if (page.codeOverride) return { tsx: page.codeOverride.code, css: "" };
  const { names, css } = pageStyles(project, page, "camel");
  const keyframes = pageKeyframes(project, page);
  const icons = iconImportLine(collectIcons(page.nodes, page.rootId));
  const body = renderNode(page.nodes, page.rootId, 2, {
    breakpoints: project.breakpoints,
    classExpr: (n) => (names.has(n.id) ? `styles.${names.get(n.id)}` : undefined),
  });
  const tsx = [
    `import type { Metadata } from "next";`,
    ...(icons ? [icons] : []),
    ...(names.size ? [`import styles from "./page.module.css";`] : []),
    ``,
    metadataBlock(page, project),
    ``,
    `export default function ${pageComponentName(page)}() {`,
    `  return (`,
    body,
    `  );`,
    `}`,
    ``,
  ].join("\n");
  return { tsx, css: [css.trimEnd(), keyframes].filter(Boolean).join("\n\n") + "\n" };
}

export function metadataBlock(page: Page, project?: Pick<Project, "name">): string {
  const { seo } = page;
  const og = seo.ogTitle || seo.ogDescription || seo.ogImage
    ? `\n  openGraph: {\n${[
        seo.ogTitle ? `    title: ${jsxString(seo.ogTitle)},` : null,
        seo.ogDescription ? `    description: ${jsxString(seo.ogDescription)},` : null,
        seo.ogImage ? `    images: [${jsxString(seo.ogImage)}],` : null,
      ].filter(Boolean).join("\n")}\n  },`
    : "";
  return `export const metadata: Metadata = {\n  title: ${jsxString(seo.title || page.name || project?.name || "")},\n  description: ${jsxString(seo.description)},${og}\n};`;
}

/** Markup + component imports of a framework page. */
function frameworkBody(project: P, page: Page, dialect: FrameworkDialect, depth: number, fc?: FrameworkComponents) {
  const refs = fc?.pages.get(page.id);
  const markup = page.codeOverride
    ? `${"  ".repeat(depth)}${dialect === "solid" ? `{/* ${OVERRIDE_NOTE} */}` : `<!-- ${OVERRIDE_NOTE} -->`}`
    : renderMarkup(page.nodes, page.rootId, depth, { dialect, classOf: tailwindClass(project), componentRefs: refs?.refs, componentAttrs: refs?.attrs });
  const names = refs && !page.codeOverride ? usedRefs(page.nodes, page.rootId, refs.refs) : [];
  const imports = names.map((n) => `import ${n} from ${JSON.stringify(componentImport(dialect, n, { page: true, depth: Math.max(0, depthOf(page) - 1) }))};`);
  return { markup, imports };
}

export function vuePage(project: P, page: Page, fc?: FrameworkComponents): string {
  const { markup, imports } = frameworkBody(project, page, "vue", 1, fc);
  return [
    ...(imports.length ? ["<script setup>", ...imports, "</script>", ""] : []),
    `<template>`,
    markup,
    `</template>`,
    ``,
  ].join("\n");
}

export function vueFilePath(page: Page): string {
  return `src/pages/${pageComponentName(page)}.vue`;
}

export function sveltePage(project: P, page: Page, fc?: FrameworkComponents): string {
  const { markup, imports } = frameworkBody(project, page, "svelte", 0, fc);
  return [
    ...(imports.length ? ["<script>", ...imports.map((l) => `  ${l}`), "</script>", ""] : []),
    `<svelte:head>`,
    ...headTags(project, page, "  "),
    `</svelte:head>`,
    ``,
    markup,
    ``,
  ].join("\n");
}

export function svelteFilePath(page: Page): string {
  const s = routeSlug(page);
  return s ? `src/routes/${s}/+page.svelte` : "src/routes/+page.svelte";
}

export function astroPage(project: P, page: Page, fc?: FrameworkComponents): string {
  const depth = Math.max(1, depthOf(page));
  const { seo } = page;
  const props = [`title={${JSON.stringify(seoTitle(project, page))}}`];
  if (seo.description) props.push(`description={${JSON.stringify(seo.description)}}`);
  if (seo.ogImage) props.push(`image={${JSON.stringify(seo.ogImage)}}`);
  const { markup, imports } = frameworkBody(project, page, "astro", 1, fc);
  return [
    `---`,
    `import Layout from "${"../".repeat(depth)}layouts/Layout.astro";`,
    ...imports,
    `---`,
    ``,
    `<Layout ${props.join(" ")}>`,
    markup,
    `</Layout>`,
    ``,
  ].join("\n");
}

export function astroFilePath(page: Page): string {
  const s = routeSlug(page);
  return s ? `src/pages/${s}.astro` : "src/pages/index.astro";
}

/* --------------------------------------------------------- code view */

export function solidPage(project: P, page: Page, fc?: FrameworkComponents): string {
  const { markup, imports } = frameworkBody(project, page, "solid", 3, fc);
  const { seo } = page;
  return [
    `import { ${seo.description ? "Meta, " : ""}Title } from "@solidjs/meta";`,
    ...imports,
    ``,
    `export default function ${pageComponentName(page)}() {`,
    `  return (`,
    `    <>`,
    `      <Title>{${JSON.stringify(seoTitle(project, page))}}</Title>`,
    ...(seo.description ? [`      <Meta name="description" content={${JSON.stringify(seo.description)}} />`] : []),
    markup,
    `    </>`,
    `  );`,
    `}`,
    ``,
  ].join("\n");
}

export function solidFilePath(page: Page): string {
  return `src/pages/${pageComponentName(page)}.jsx`;
}

/** Angular file base of a page: home.page, a-propos.page… */
export function angularPageBase(page: Pick<Page, "path">): string {
  return `src/app/pages/${routeSlug(page).replace(/\//g, "-") || "home"}.page`;
}

export function angularPage(project: P, page: Page): { ts: string; html: string } {
  const name = pageComponentName(page);
  const base = angularPageBase(page).split("/").pop()!;
  const html = page.codeOverride
    ? `<!-- ${OVERRIDE_NOTE} -->\n`
    : renderMarkup(page.nodes, page.rootId, 0, { dialect: "angular", classOf: tailwindClass(project) }) + "\n";
  const description = page.seo.description;
  const ts = [
    `import { Component${description ? ", inject" : ""} } from "@angular/core";`,
    ...(description ? [`import { Meta } from "@angular/platform-browser";`] : []),
    ``,
    `@Component({`,
    `  selector: "app-${base.replace(/\.page$/, "")}-page",`,
    `  templateUrl: "./${base}.html",`,
    `})`,
    `export class ${name} {`,
    ...(description ? [`  constructor() {`, `    inject(Meta).updateTag({ name: "description", content: ${JSON.stringify(description)} });`, `  }`] : []),
    `}`,
    ``,
  ].join("\n");
  return { ts, html };
}

/** Extra file shown in the code view when the page uses click interactions. */
export function interactionsFile(page: Page, target: CodeTarget): CodeFile[] {
  if (page.codeOverride || !pageHasInteractions(page)) return [];
  const path = {
    "react-tailwind": "public/sf-interactions.js", "react-css": "public/sf-interactions.js", "html-tailwind": "scripts/interactions.js",
    "html-css": "scripts/interactions.js", vue: "src/interactions.js", svelte: "src/lib/interactions.js", astro: "src/scripts/interactions.js",
    solid: "src/interactions.js", angular: "public/sf-interactions.js",
  }[target];
  return [{ path, language: "js", code: INTERACTIONS_JS }];
}

/** Where the 3D runtime lives in each output language. */
export const SCENE3D_PATHS: Record<CodeTarget, string> = {
  "react-tailwind": "app/sf-scene3d.js", "react-css": "app/sf-scene3d.js", "html-tailwind": "scripts/scene3d.js",
  "html-css": "scripts/scene3d.js", vue: "src/scene3d.js", svelte: "src/lib/scene3d.js", astro: "src/scripts/scene3d.js",
  solid: "src/scene3d.js", angular: "public/sf-scene3d.js",
};

/** Extra file shown in the code view when the page contains a 3D scene. */
export function scene3dFile(page: Page, target: CodeTarget): CodeFile[] {
  if (page.codeOverride || !pageHasScenes(page)) return [];
  return [{ path: SCENE3D_PATHS[target], language: "js", code: SCENE3D_JS }];
}

/** Files shown in the code view for one page in the chosen language. */
export function generatePageFiles(project: P, page: Page, target: CodeTarget): CodeFile[] {
  return [...pageFiles(project, page, target), ...interactionsFile(page, target), ...scene3dFile(page, target)];
}

function pageFiles(project: P, page: Page, target: CodeTarget): CodeFile[] {
  switch (target) {
    case "react-tailwind": {
      const dir = routeSlug(page) ? `app/${routeSlug(page)}` : "app";
      return [{ path: `${dir}/page.tsx`, language: "tsx", code: generatePageCode(project, page) }];
    }
    case "react-css": {
      const dir = routeSlug(page) ? `app/${routeSlug(page)}` : "app";
      const { tsx, css } = reactCssPage(project, page);
      return [
        { path: `${dir}/page.tsx`, language: "tsx", code: tsx },
        ...(css.trim() ? [{ path: `${dir}/page.module.css`, language: "css" as const, code: css }] : []),
        { path: "app/globals.css", language: "css", code: siteCss(project) },
      ];
    }
    case "html-tailwind":
      return [
        { path: htmlFilePath(page), language: "html", code: htmlPage(project, page, "tailwind") },
        { path: "styles/site.css", language: "css", code: htmlSiteCss(project, "tailwind") },
      ];
    case "html-css": {
      const { names, css } = pageStyles(project, page, "kebab");
      const href = cssPagePath(page);
      return [
        { path: htmlFilePath(page), language: "html", code: htmlPage(project, page, "css", { href, names }) },
        { path: href, language: "css", code: css },
        { path: "styles/site.css", language: "css", code: htmlSiteCss(project, "css") },
      ];
    }
    case "vue": {
      const fc = frameworkComponents(project, "vue");
      return [
        { path: vueFilePath(page), language: "vue", code: vuePage(project, page, fc) },
        ...pageComponentFiles(fc, page, "vue").map(([path, code]) => ({ path, language: "vue" as const, code })),
        { path: "src/style.css", language: "css", code: tailwindEntryCss(project, { importTailwind: true, assetPrefix: "/assets/" }) },
      ];
    }
    case "svelte": {
      const fc = frameworkComponents(project, "svelte");
      return [
        { path: svelteFilePath(page), language: "svelte", code: sveltePage(project, page, fc) },
        ...pageComponentFiles(fc, page, "svelte").map(([path, code]) => ({ path, language: "svelte" as const, code })),
        { path: "src/app.css", language: "css", code: tailwindEntryCss(project, { importTailwind: true, assetPrefix: "/assets/" }) },
      ];
    }
    case "astro": {
      const fc = frameworkComponents(project, "astro");
      return [
        { path: astroFilePath(page), language: "astro", code: astroPage(project, page, fc) },
        ...pageComponentFiles(fc, page, "astro").map(([path, code]) => ({ path, language: "astro" as const, code })),
        { path: "src/styles/global.css", language: "css", code: tailwindEntryCss(project, { importTailwind: true, assetPrefix: "/assets/" }) },
      ];
    }
    case "solid": {
      const fc = frameworkComponents(project, "solid");
      return [
        { path: solidFilePath(page), language: "jsx", code: solidPage(project, page, fc) },
        ...pageComponentFiles(fc, page, "solid").map(([path, code]) => ({ path, language: "jsx" as const, code })),
        { path: "src/index.css", language: "css", code: tailwindEntryCss(project, { importTailwind: true, assetPrefix: "/assets/" }) },
      ];
    }
    case "angular": {
      const { ts, html } = angularPage(project, page);
      return [
        { path: `${angularPageBase(page)}.html`, language: "html", code: html },
        { path: `${angularPageBase(page)}.ts`, language: "ts", code: ts },
        { path: "src/styles.css", language: "css", code: tailwindEntryCss(project, { importTailwind: true, assetPrefix: "/assets/" }) },
      ];
    }
  }
}
