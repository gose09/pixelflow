/**
 * Export a project as a runnable Next.js (App Router) + Tailwind v4 project.
 * Returns an in-memory file map; `zipFiles` turns it into a ZIP.
 */
import JSZip from "jszip";
import { collectIcons, iconImportLine, jsxString, pageComponentName, renderNode, type CodegenOptions } from "../codegen/jsx";
import { assetFileName, BUILTIN_ASSETS } from "../model/assets";
import type { Page, Project } from "../model/schema";
import { toComponentName } from "../security/sanitize";
import { animationKeyframes, projectAnimationCss } from "../model/animations";
import { exportProjectJson } from "./json";
import { INTERACTIONS_JS, projectHasInteractions } from "../model/interactions";
import { SCENE3D_JS, THREE_VERSION, projectHasScenes } from "../model/scene3d";
import { componentApis, componentFile, instanceRefs, usedRefs, type InstanceRefs } from "./react-components";

export type FileContent = string | Uint8Array;
export type FileMap = Record<string, FileContent>;

export interface ExportResult {
  files: FileMap;
  warnings: string[];
}

export interface ExportOptions {
  /** Load an uploaded asset's bytes. Missing assets produce a warning. */
  readAsset: (fileName: string) => Promise<Uint8Array | null>;
  generator?: string;
}

const VERSIONS = {
  next: "^16.0.0",
  react: "^19.2.0",
  "react-dom": "^19.2.0",
  "lucide-react": "^0.540.0",
  tailwindcss: "^4.1.0",
  "@tailwindcss/postcss": "^4.1.0",
  typescript: "^5.9.0",
  "@types/node": "^22.0.0",
  "@types/react": "^19.0.0",
  "@types/react-dom": "^19.0.0",
};

function slug(name: string): string {
  return name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "studioflow-site";
}

function metadataBlock(page: Page): string {
  const { seo } = page;
  const og = seo.ogTitle || seo.ogDescription || seo.ogImage
    ? `\n  openGraph: {\n${[
        seo.ogTitle ? `    title: ${jsxString(seo.ogTitle)},` : null,
        seo.ogDescription ? `    description: ${jsxString(seo.ogDescription)},` : null,
        seo.ogImage ? `    images: [${jsxString(seo.ogImage)}],` : null,
      ].filter(Boolean).join("\n")}\n  },`
    : "";
  return `export const metadata: Metadata = {\n  title: ${jsxString(seo.title || page.name)},\n  description: ${jsxString(seo.description)},${og}\n};`;
}

function globalsCss(project: Project): string {
  const colors = Object.entries(project.tokens.colors).map(([k, v]) => `  --color-${k}: ${v};`);
  const fonts = Object.entries(project.tokens.fonts).map(([k, v]) => `  --font-${k}: ${v};`);
  const fontFaces = project.assets
    .filter((a) => a.kind === "font")
    .map((a) => `@font-face {\n  font-family: ${JSON.stringify(a.name)};\n  src: url("/assets/${a.fileName}");\n  font-display: swap;\n}`);
  return [
    `@import "tailwindcss";`,
    ``,
    `/* Design tokens from StudioFlow */`,
    `@theme {`,
    ...colors,
    ...fonts,
    `}`,
    ``,
    ...fontFaces.flatMap((f) => [f, ""]),
    `/* Animation timelines used by animate-[sf-*] classes (built-in + project) */`,
    projectAnimationCss(project),
    ``,
  ].join("\n");
}

interface ComponentFile {
  name: string;
  code: string;
}

/**
 * Top-level named blocks of a page (Navbar, Hero, Footer…) become reusable
 * component files. Identical blocks across pages share one file.
 */
function extractComponents(
  project: Project,
  page: Page,
  registry: Map<string, ComponentFile>,
  linked: InstanceRefs,
  reserved: Set<string>,
): Map<string, string> {
  const refs = new Map<string, string>(linked.refs);
  const root = page.nodes[page.rootId];
  if (!root) return refs;
  for (const childId of root.children) {
    const child = page.nodes[childId];
    if (!child?.name || linked.refs.has(childId)) continue;
    const base = toComponentName(child.name, "Section");
    if (base === pageComponentName(page)) continue;
    const opts: CodegenOptions = { breakpoints: project.breakpoints, componentRefs: linked.refs, componentProps: linked.props };
    const icons = iconImportLine(collectIcons(page.nodes, childId, linked.refs));
    const imports = usedRefs(page.nodes, childId, linked.refs).map((n) => `import ${n} from "@/components/${n}";`);
    const code = [
      ...(icons ? [icons] : []),
      ...imports,
      ...(icons || imports.length ? [""] : []),
      `export default function ${"__NAME__"}() {`,
      `  return (`,
      renderNode(page.nodes, childId, 2, opts),
      `  );`,
      `}`,
      ``,
    ].join("\n");
    let name = base;
    for (let i = 2; reserved.has(name) || (registry.has(name) && registry.get(name)!.code !== code); i++) name = `${base}${i}`;
    registry.set(name, { name, code });
    refs.set(childId, name);
  }
  return refs;
}

function pageFile(project: Project, page: Page, refs: Map<string, string>, refProps: Map<string, string[]>): string {
  const header = [`import type { Metadata } from "next";`];
  if (page.codeOverride) {
    const code = page.codeOverride.code;
    return code.includes("export const metadata") ? code : `${header.join("\n")}\n\n${metadataBlock(page)}\n\n${code}`;
  }
  const opts: CodegenOptions = { breakpoints: project.breakpoints, componentRefs: refs, componentProps: refProps };
  const icons = iconImportLine(collectIcons(page.nodes, page.rootId, refs));
  if (icons) header.push(icons);
  for (const name of usedRefs(page.nodes, page.rootId, refs)) header.push(`import ${name} from "@/components/${name}";`);
  return [
    ...header,
    ``,
    metadataBlock(page),
    ``,
    `export default function ${pageComponentName(page)}() {`,
    `  return (`,
    renderNode(page.nodes, page.rootId, 2, opts),
    `  );`,
    `}`,
    ``,
  ].join("\n");
}

function readme(project: Project): string {
  const routes = project.pages.map((p) => `| ${p.name} | \`${p.path}\` | \`app${p.path === "/" ? "" : p.path}/page.tsx\` |`).join("\n");
  return `# ${project.name}

Site exporté depuis **StudioFlow**. Projet Next.js (App Router) + Tailwind CSS v4.

## Démarrer

\`\`\`bash
npm install
npm run dev
\`\`\`

Puis ouvrir http://localhost:3000.

## Pages

| Page | Route | Fichier |
| --- | --- | --- |
${routes}

## Structure

- \`app/\` : pages et layout (métadonnées SEO incluses).
- \`components/\` : composants React. Les composants liés de StudioFlow deviennent des composants à props
  (textes, liens, images) avec une prop \`variant\` typée ; les blocs nommés deviennent des sections.
- \`app/globals.css\` : tokens de design (\`@theme\`) et animations.
- \`public/assets/\` : images, polices et fichiers du projet.
- \`design/design.json\` : modèle de document StudioFlow complet (ré-importable).

Le responsive est *desktop-first* : les classes \`max-lg:\` (tablette) et \`max-md:\` (mobile) surchargent les styles desktop.
`;
}

function claudeMd(project: Project): string {
  return `# CLAUDE.md — ${project.name}

Ce site a été conçu dans StudioFlow puis exporté. Conventions à respecter :

- Next.js App Router, TypeScript strict, Tailwind CSS v4 (pas de tailwind.config : les tokens sont dans \`app/globals.css\` via \`@theme\`).
- Responsive desktop-first : styles de base = desktop, \`max-lg:\` = tablette (<1024px), \`max-md:\` = mobile (<768px).
- Couleurs de marque : utiliser les tokens (\`bg-primary\`, \`text-primary-foreground\`…) plutôt que des valeurs brutes.
- Animations : classes \`animate-[sf-<nom>_<durée>_<easing>_<délai>[_<répétitions>][_<direction>]_both]\` + \`motion-reduce:animate-none\` ; déclencheurs scroll via \`[animation-timeline:view()]\`, survol via \`motion-safe:hover:animate-[…]\`. Les timelines (keyframes) sont dans globals.css.
- \`design/design.json\` décrit le design source (pages, arbres de composants, breakpoints, assets). Le consulter avant de restructurer une page.
- Les images sont dans \`public/assets/\` ; ne pas renommer les fichiers sans mettre à jour les références.
`;
}

export async function exportNextProject(project: Project, options: ExportOptions): Promise<ExportResult> {
  const files: FileMap = {};
  const warnings: string[] = [];
  const registry = new Map<string, ComponentFile>();
  const pageNames = new Set(project.pages.map((p) => pageComponentName(p)));
  const apis = componentApis(project, pageNames);
  const linkedNames = new Set([...apis.values()].map((a) => a.name));
  const anyIcons =
    project.pages.some((p) => collectIcons(p.nodes, p.rootId).length > 0 || p.codeOverride?.code.includes("lucide-react")) ||
    project.components.some((c) => collectIcons(c.nodes, c.rootId).length > 0);

  const deps: Record<string, string> = { next: VERSIONS.next, react: VERSIONS.react, "react-dom": VERSIONS["react-dom"] };
  if (anyIcons) deps["lucide-react"] = VERSIONS["lucide-react"];
  if (projectHasScenes(project)) deps.three = `^${THREE_VERSION}`;
  files["package.json"] = JSON.stringify({
    name: slug(project.name),
    version: "0.1.0",
    private: true,
    scripts: { dev: "next dev", build: "next build", start: "next start" },
    dependencies: deps,
    devDependencies: {
      "@tailwindcss/postcss": VERSIONS["@tailwindcss/postcss"],
      tailwindcss: VERSIONS.tailwindcss,
      typescript: VERSIONS.typescript,
      "@types/node": VERSIONS["@types/node"],
      "@types/react": VERSIONS["@types/react"],
      "@types/react-dom": VERSIONS["@types/react-dom"],
    },
  }, null, 2) + "\n";
  files["tsconfig.json"] = JSON.stringify({
    compilerOptions: {
      target: "ES2017", lib: ["dom", "dom.iterable", "esnext"], allowJs: false, skipLibCheck: true, strict: true, noEmit: true,
      esModuleInterop: true, module: "esnext", moduleResolution: "bundler", resolveJsonModule: true, isolatedModules: true,
      jsx: "react-jsx", incremental: true, plugins: [{ name: "next" }], paths: { "@/*": ["./*"] },
    },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts", ".next/dev/types/**/*.ts"],
    exclude: ["node_modules"],
  }, null, 2) + "\n";
  files["next.config.ts"] = `import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {};\n\nexport default nextConfig;\n`;
  files["postcss.config.mjs"] = `const config = {\n  plugins: {\n    "@tailwindcss/postcss": {},\n  },\n};\n\nexport default config;\n`;
  files[".gitignore"] = `node_modules\n.next\nout\nnext-env.d.ts\n*.tsbuildinfo\n.env*\n`;
  files["README.md"] = readme(project);
  files["CLAUDE.md"] = claudeMd(project);
  files["app/globals.css"] = globalsCss(project);

  const home = project.pages.find((p) => p.isHome) ?? project.pages[0]!;
  const interactive = projectHasInteractions(project);
  if (interactive) files["public/sf-interactions.js"] = INTERACTIONS_JS;
  const scenes = projectHasScenes(project);
  if (scenes) Object.assign(files, nextScene3dFiles());
  files["app/layout.tsx"] = `import type { Metadata } from "next";
${interactive ? `import Script from "next/script";\n` : ""}${scenes ? `import Scenes3D from "./Scenes3D";\n` : ""}import "./globals.css";

export const metadata: Metadata = {
  title: ${jsxString(home.seo.title || project.name)},
  description: ${jsxString(home.seo.description)},
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang=${jsxString(project.settings.lang)}>
      <body className="antialiased">
        {children}${interactive ? `\n        <Script src="/sf-interactions.js" strategy="afterInteractive" />` : ""}${scenes ? `\n        <Scenes3D />` : ""}
      </body>
    </html>
  );
}
`;

  for (const page of project.pages) {
    const linked = page.codeOverride ? { refs: new Map<string, string>(), props: new Map<string, string[]>() } : instanceRefs(page, apis);
    const refs = page.codeOverride ? new Map<string, string>() : extractComponents(project, page, registry, linked, linkedNames);
    const dir = page.path === "/" ? "app" : `app${page.path}`;
    files[`${dir}/page.tsx`] = pageFile(project, page, refs, linked.props);
    if (page.codeOverride) warnings.push(`La page « ${page.name} » utilise du code personnalisé conservé (hors périmètre visuel).`);
    for (const n of Object.values(page.nodes)) {
      if (n.animation && !animationKeyframes(n.animation.preset, project))
        warnings.push(`Animation inconnue « ${n.animation.preset} » sur la page « ${page.name} ».`);
    }
  }
  for (const c of registry.values()) files[`components/${c.name}.tsx`] = c.code.replace("__NAME__", c.name);
  for (const component of project.components) {
    const api = apis.get(component.id)!;
    files[`components/${api.name}.tsx`] = componentFile(project, component, api);
  }

  await collectAssets(project, options, files, warnings, "public/assets/");

  files["design/design.json"] = JSON.stringify(exportProjectJson(project, options.generator), null, 2) + "\n";
  return { files, warnings };
}

/** Every uploaded asset + any referenced built-in asset, written under `dir`. */
export async function collectAssets(project: Project, options: ExportOptions, files: FileMap, warnings: string[], dir: string): Promise<void> {
  const known = new Set(project.assets.map((a) => a.fileName));
  for (const asset of project.assets) {
    const bytes = await options.readAsset(asset.fileName);
    if (bytes) files[`${dir}${asset.fileName}`] = bytes;
    else warnings.push(`Le fichier « ${asset.name} » (${asset.fileName}) est introuvable dans le stockage.`);
  }
  const referenced = new Set<string>();
  for (const page of project.pages) {
    for (const n of Object.values(page.nodes)) for (const key of ["src", "poster"]) {
      const f = assetFileName(n.props[key]);
      if (f) referenced.add(f);
    }
    const og = assetFileName(page.seo.ogImage);
    if (og) referenced.add(og);
  }
  for (const f of referenced) {
    if (known.has(f)) continue;
    const builtin = BUILTIN_ASSETS[f];
    if (builtin) files[`${dir}${f}`] = builtin.content;
    else warnings.push(`Référence de fichier cassée : /assets/${f}`);
  }
}

export function projectSlug(name: string): string {
  return slug(name);
}

export async function zipFiles(files: FileMap, rootFolder = "studioflow-export"): Promise<Uint8Array> {
  const zip = new JSZip();
  const folder = zip.folder(rootFolder)!;
  for (const [path, content] of Object.entries(files)) folder.file(path, content);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

/** Next.js: the 3D runtime is bundled with three.js and started by a client component in the layout. */
export function nextScene3dFiles(): FileMap {
  return {
    "app/sf-scene3d.js": SCENE3D_JS,
    "app/sf-scene3d.d.ts": "export {};\n",
    "app/Scenes3D.tsx": `"use client";
import { useEffect } from "react";

/** Starts the three.js scenes ([data-sf-3d] elements) in the browser only. */
export default function Scenes3D() {
  useEffect(() => {
    void import("./sf-scene3d.js");
  }, []);
  return null;
}
`,
  };
}
