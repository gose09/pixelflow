/**
 * Export a project in any output language (see codegen/targets.ts).
 * React + Tailwind delegates to the Next.js exporter; the other targets are
 * complete, buildable projects generated one way from the model.
 */
import { collectIcons, jsxString, pageComponentName } from "../codegen/jsx";
import { escapeAttr, escapeText } from "../codegen/markup";
import { siteCss } from "../codegen/css";
import {
  angularPage, angularPageBase, astroFilePath, astroPage, cssPagePath, solidFilePath, solidPage, htmlFilePath, htmlPage, htmlSiteCss, pageStyles, reactCssPage, routeSlug,
  svelteFilePath, sveltePage, tailwindEntryCss, targetInfo, vueFilePath, vuePage, type CodeTarget,
} from "../codegen/targets";
import { animationKeyframes } from "../model/animations";
import { INTERACTIONS_JS, projectHasInteractions } from "../model/interactions";
import { SCENE3D_JS, THREE_VERSION, projectHasScenes, threeImportMap } from "../model/scene3d";
import type { Project } from "../model/schema";
import { exportProjectJson } from "./json";
import { frameworkComponents } from "../codegen/components-markup";
import { collectAssets, exportNextProject, nextScene3dFiles, projectSlug, type ExportOptions, type ExportResult, type FileMap } from "./next-project";

const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";

/** Dependency ranges of the generated projects (checked by building each target). */
export const TARGET_VERSIONS = {
  next: "^16.0.0",
  react: "^19.2.0",
  "react-dom": "^19.2.0",
  "lucide-react": "^0.540.0",
  typescript: "^5.9.0",
  "@types/node": "^22.0.0",
  "@types/react": "^19.0.0",
  "@types/react-dom": "^19.0.0",
  vue: "^3.5.0",
  "vue-router": "^4.5.0",
  vite: "^7.0.0",
  "@vitejs/plugin-vue": "^6.0.0",
  tailwindcss: "^4.1.0",
  "@tailwindcss/vite": "^4.1.0",
  svelte: "^5.0.0",
  "@sveltejs/kit": "^2.20.0",
  "@sveltejs/adapter-static": "^3.0.0",
  "@sveltejs/vite-plugin-svelte": "^6.0.0",
  astro: "^5.0.0",
  "solid-js": "^1.9.0",
  "@solidjs/router": "^0.16.0",
  "@solidjs/meta": "^0.29.0",
  "vite-plugin-solid": "^2.11.0",
  "@angular/core": "^22.0.0",
  "@angular/common": "^22.0.0",
  "@angular/compiler": "^22.0.0",
  "@angular/platform-browser": "^22.0.0",
  "@angular/router": "^22.0.0",
  "@angular/build": "^22.0.0",
  "@angular/cli": "^22.0.0",
  "@angular/compiler-cli": "^22.0.0",
  "typescript-angular": "~6.0.0",
  rxjs: "^7.8.0",
  tslib: "^2.8.0",
  "@tailwindcss/postcss": "^4.1.0",
  postcss: "^8.5.0",
} as const;

/** three.js, only for projects that contain a 3D scene. */
const threeDep = (project: Project): Record<string, string> => (projectHasScenes(project) ? { three: `^${THREE_VERSION}` } : {});

const pick = (...names: (keyof typeof TARGET_VERSIONS)[]): Record<string, string> => Object.fromEntries(names.map((n) => [n, TARGET_VERSIONS[n]]));

function warnings(project: Project, target: CodeTarget): string[] {
  const out: string[] = [];
  for (const page of project.pages) {
    if (page.codeOverride) {
      out.push(target === "react-css"
        ? `La page « ${page.name} » utilise du code personnalisé conservé tel quel : ses classes Tailwind n'auront pas d'effet sans Tailwind.`
        : `La page « ${page.name} » utilise du code React personnalisé : elle est remplacée par un commentaire dans ce format.`);
    }
    for (const n of Object.values(page.nodes)) {
      if (n.animation && !animationKeyframes(n.animation.preset, project))
        out.push(`Animation inconnue « ${n.animation.preset} » sur la page « ${page.name} ».`);
      if (n.extraClasses.length && targetInfo(target).styling === "css")
        out.push(`Classes Tailwind non converties en CSS sur « ${n.name ?? n.type} » (${page.name}) : ${n.extraClasses.join(" ")}`);
    }
  }
  return out;
}

function readme(project: Project, target: CodeTarget, start: string, structure: string[]): string {
  const info = targetInfo(target);
  return `# ${project.name}

Site exporté depuis **StudioFlow** au format **${info.label}** (${info.description}).

## Démarrer

${start}

## Structure

${structure.map((s) => `- ${s}`).join("\n")}
- \`design/design.json\` : modèle StudioFlow complet (ré-importable dans StudioFlow).

Le responsive est *desktop-first* : les styles de base visent l'ordinateur, les surcharges s'appliquent
sous ${project.breakpoints.map((b) => `${b.below}px (${b.label})`).join(" et ")}.
`;
}

const NPM_START = (port: number) => `\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n\nPuis ouvrir http://localhost:${port}. Version de production : \`npm run build\`.`;

/* ------------------------------------------------------------------ HTML */

async function exportHtml(project: Project, styling: "tailwind" | "css", options: ExportOptions, warns: string[]): Promise<FileMap> {
  const files: FileMap = {};
  for (const page of project.pages) {
    if (styling === "css") {
      const { names, css } = pageStyles(project, page, "kebab");
      const href = cssPagePath(page);
      files[htmlFilePath(page)] = htmlPage(project, page, "css", { href, names });
      files[href] = css;
    } else {
      files[htmlFilePath(page)] = htmlPage(project, page, "tailwind");
    }
  }
  files["styles/site.css"] = htmlSiteCss(project, styling);
  if (projectHasInteractions(project)) files["scripts/interactions.js"] = INTERACTIONS_JS;
  if (projectHasScenes(project)) files["scripts/scene3d.js"] = SCENE3D_JS;
  files["README.md"] = readme(project, styling === "css" ? "html-css" : "html-tailwind",
    `Aucune installation : ouvrir \`index.html\` dans un navigateur. Pour un vrai serveur local :\n\n\`\`\`bash\nnpx serve .\n\`\`\`` +
      (styling === "tailwind"
        ? `\n\nTailwind CSS est chargé par CDN (\`@tailwindcss/browser\`), pratique pour un site simple. Pour la production, compiler une feuille\nstatique avec \`npx @tailwindcss/cli -i input.css -o styles/tailwind.css --minify\` et remplacer le script CDN par un \`<link>\`.`
        : ""),
    [
      "`index.html`, `<page>/index.html` : une page HTML par route (liens relatifs, fonctionne aussi hors serveur).",
      styling === "css"
        ? "`styles/site.css` : reset, tokens (variables CSS), polices et animations ; `styles/<page>.css` : styles de chaque page."
        : "`styles/site.css` : polices et animations ; le thème Tailwind (tokens) est dans chaque page.",
      "`assets/` : images, polices et fichiers.",
    ]);
  await collectAssets(project, options, files, warns, "assets/");
  return files;
}

/* --------------------------------------------------------- React + CSS */

async function exportReactCss(project: Project, options: ExportOptions, warns: string[]): Promise<FileMap> {
  const files: FileMap = {};
  const anyIcons = project.pages.some((p) => collectIcons(p.nodes, p.rootId).length > 0 || p.codeOverride?.code.includes("lucide-react"));
  const deps = pick("next", "react", "react-dom");
  if (anyIcons) deps["lucide-react"] = TARGET_VERSIONS["lucide-react"];
  const scenes = projectHasScenes(project);
  if (scenes) deps.three = `^${THREE_VERSION}`;
  files["package.json"] = json({
    name: projectSlug(project.name), version: "0.1.0", private: true,
    scripts: { dev: "next dev", build: "next build", start: "next start" },
    dependencies: deps,
    devDependencies: pick("typescript", "@types/node", "@types/react", "@types/react-dom"),
  });
  files["tsconfig.json"] = json({
    compilerOptions: {
      target: "ES2017", lib: ["dom", "dom.iterable", "esnext"], allowJs: false, skipLibCheck: true, strict: true, noEmit: true,
      esModuleInterop: true, module: "esnext", moduleResolution: "bundler", resolveJsonModule: true, isolatedModules: true,
      jsx: "react-jsx", incremental: true, plugins: [{ name: "next" }], paths: { "@/*": ["./*"] },
    },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts", ".next/dev/types/**/*.ts"],
    exclude: ["node_modules"],
  });
  files["next.config.ts"] = `import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {};\n\nexport default nextConfig;\n`;
  files[".gitignore"] = `node_modules\n.next\nout\nnext-env.d.ts\n*.tsbuildinfo\n.env*\n`;
  files["app/globals.css"] = siteCss(project, "/assets/");
  const home = project.pages.find((p) => p.isHome) ?? project.pages[0]!;
  const interactive = projectHasInteractions(project);
  if (scenes) Object.assign(files, nextScene3dFiles());
  if (interactive) files["public/sf-interactions.js"] = INTERACTIONS_JS;
  files["app/layout.tsx"] = `import type { Metadata } from "next";
${interactive ? `import Script from "next/script";\n` : ""}${scenes ? `import Scenes3D from "./Scenes3D";\n` : ""}import "./globals.css";

export const metadata: Metadata = {
  title: ${jsxString(home.seo.title || project.name)},
  description: ${jsxString(home.seo.description)},
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang=${jsxString(project.settings.lang)}>
      <body>
        {children}${interactive ? `\n        <Script src="/sf-interactions.js" strategy="afterInteractive" />` : ""}${scenes ? `\n        <Scenes3D />` : ""}
      </body>
    </html>
  );
}
`;
  for (const page of project.pages) {
    const dir = routeSlug(page) ? `app/${routeSlug(page)}` : "app";
    const { tsx, css } = reactCssPage(project, page);
    files[`${dir}/page.tsx`] = tsx;
    if (css.trim()) files[`${dir}/page.module.css`] = css;
  }
  files["README.md"] = readme(project, "react-css", NPM_START(3000), [
    "`app/**/page.tsx` : pages React (métadonnées SEO incluses), chacune avec son `page.module.css`.",
    "`app/globals.css` : reset, tokens de design (variables CSS), polices et animations.",
    "`public/assets/` : images, polices et fichiers.",
  ]);
  await collectAssets(project, options, files, warns, "public/assets/");
  return files;
}

/* ------------------------------------------------------------------ Vue */

async function exportVue(project: Project, options: ExportOptions, warns: string[]): Promise<FileMap> {
  const files: FileMap = {};
  files["package.json"] = json({
    name: projectSlug(project.name), version: "0.1.0", private: true, type: "module",
    scripts: { dev: "vite", build: "vite build", preview: "vite preview" },
    dependencies: { ...pick("vue", "vue-router"), ...threeDep(project) },
    devDependencies: pick("vite", "@vitejs/plugin-vue", "tailwindcss", "@tailwindcss/vite"),
  });
  files["vite.config.js"] = `import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [vue(), tailwindcss()],
});
`;
  files[".gitignore"] = `node_modules\ndist\n`;
  const home = project.pages.find((p) => p.isHome) ?? project.pages[0]!;
  files["index.html"] = `<!doctype html>
<html lang="${escapeAttr(project.settings.lang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeText(home.seo.title || project.name)}</title>
  </head>
  <body class="antialiased">
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
`;
  const interactive = projectHasInteractions(project);
  if (interactive) files["src/interactions.js"] = INTERACTIONS_JS;
  const scenes = projectHasScenes(project);
  if (scenes) files["src/scene3d.js"] = SCENE3D_JS;
  files["src/main.js"] = `import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router.js";
import "./style.css";
${interactive ? `import "./interactions.js";\n` : ""}${scenes ? `import "./scene3d.js";\n` : ""}
createApp(App).use(router).mount("#app");
`;
  files["src/App.vue"] = `<template>\n  <RouterView />\n</template>\n`;
  const routes = project.pages.map((p) =>
    `  {\n    path: ${jsxString(p.path)},\n    component: () => import("./pages/${pageComponentName(p)}.vue"),\n    meta: { title: ${jsxString(p.seo.title || p.name)}, description: ${jsxString(p.seo.description)} },\n  },`);
  files["src/router.js"] = `import { createRouter, createWebHistory } from "vue-router";

const routes = [
${routes.join("\n")}
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

// Titre et description de chaque page.
router.afterEach((to) => {
  if (to.meta.title) document.title = to.meta.title;
  let meta = document.querySelector('meta[name="description"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "description");
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", to.meta.description ?? "");
});
`;
  files["src/style.css"] = tailwindEntryCss(project, { importTailwind: true, assetPrefix: "/assets/" });
  const vc = frameworkComponents(project, "vue");
  for (const [path, code] of vc.files) files[path] = code;
  for (const page of project.pages) files[vueFilePath(page)] = vuePage(project, page, vc);
  files["README.md"] = readme(project, "vue", NPM_START(5173), [
    "`src/pages/*.vue` : une page par route (templates Vue + classes Tailwind).",
    "`src/router.js` : routes, titres et descriptions des pages.",
    "`src/style.css` : Tailwind, tokens de design (`@theme`), polices et animations.",
    "`public/assets/` : images, polices et fichiers.",
  ]);
  await collectAssets(project, options, files, warns, "public/assets/");
  return files;
}

/* --------------------------------------------------------------- Svelte */

async function exportSvelte(project: Project, options: ExportOptions, warns: string[]): Promise<FileMap> {
  const files: FileMap = {};
  files["package.json"] = json({
    name: projectSlug(project.name), version: "0.1.0", private: true, type: "module",
    scripts: { dev: "vite dev", build: "vite build", preview: "vite preview", prepare: "svelte-kit sync || echo ''" },
    devDependencies: { ...pick("@sveltejs/adapter-static", "@sveltejs/kit", "@sveltejs/vite-plugin-svelte", "svelte", "vite", "tailwindcss", "@tailwindcss/vite"), ...threeDep(project) },
  });
  files["svelte.config.js"] = `import adapter from "@sveltejs/adapter-static";

/** @type {import('@sveltejs/kit').Config} */
const config = {
  kit: {
    adapter: adapter(),
    prerender: { handleHttpError: "warn" },
  },
};

export default config;
`;
  files["vite.config.js"] = `import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tailwindcss(), sveltekit()],
});
`;
  files["jsconfig.json"] = json({ extends: "./.svelte-kit/tsconfig.json" });
  files[".gitignore"] = `node_modules\n.svelte-kit\nbuild\n`;
  files["src/app.html"] = `<!doctype html>
<html lang="${escapeAttr(project.settings.lang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    %sveltekit.head%
  </head>
  <body class="antialiased" data-sveltekit-preload-data="hover">
    <div style="display: contents">%sveltekit.body%</div>
  </body>
</html>
`;
  files["src/app.css"] = tailwindEntryCss(project, { importTailwind: true, assetPrefix: "/assets/" });
  const interactive = projectHasInteractions(project);
  if (interactive) files["src/lib/interactions.js"] = INTERACTIONS_JS;
  const scenes = projectHasScenes(project);
  if (scenes) files["src/lib/scene3d.js"] = SCENE3D_JS;
  files["src/routes/+layout.svelte"] = `<script>\n  import "../app.css";\n${interactive ? `  import "$lib/interactions.js";\n` : ""}${scenes ? `  import { onMount } from "svelte";\n\n  // Scènes 3D : three.js ne tourne que dans le navigateur.\n  onMount(() => import("$lib/scene3d.js"));\n` : ""}\n  let { children } = $props();\n</script>\n\n{@render children()}\n`;
  files["src/routes/+layout.js"] = `// Site statique : chaque page est pré-rendue en HTML.\nexport const prerender = true;\n`;
  const sc = frameworkComponents(project, "svelte");
  for (const [path, code] of sc.files) files[path] = code;
  for (const page of project.pages) files[svelteFilePath(page)] = sveltePage(project, page, sc);
  files["README.md"] = readme(project, "svelte", NPM_START(5173) + "\n\nLe build produit un site statique dans `build/`.", [
    "`src/routes/**/+page.svelte` : une page par route (balises `<svelte:head>` pour le SEO).",
    "`src/app.css` : Tailwind, tokens de design (`@theme`), polices et animations.",
    "`static/assets/` : images, polices et fichiers.",
  ]);
  await collectAssets(project, options, files, warns, "static/assets/");
  return files;
}

/* ---------------------------------------------------------------- Astro */

async function exportAstro(project: Project, options: ExportOptions, warns: string[]): Promise<FileMap> {
  const files: FileMap = {};
  files["package.json"] = json({
    name: projectSlug(project.name), version: "0.1.0", private: true, type: "module",
    scripts: { dev: "astro dev", build: "astro build", preview: "astro preview" },
    dependencies: { ...pick("astro", "tailwindcss", "@tailwindcss/vite"), ...threeDep(project) },
  });
  files["astro.config.mjs"] = `import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  vite: { plugins: [tailwindcss()] },
});
`;
  files["tsconfig.json"] = json({ extends: "astro/tsconfigs/strict", include: [".astro/types.d.ts", "**/*"], exclude: ["dist"] });
  files[".gitignore"] = `node_modules\ndist\n.astro\n`;
  files["src/styles/global.css"] = tailwindEntryCss(project, { importTailwind: true, assetPrefix: "/assets/" });
  const interactive = projectHasInteractions(project);
  if (interactive) files["src/scripts/interactions.js"] = INTERACTIONS_JS;
  const scenes = projectHasScenes(project);
  if (scenes) files["src/scripts/scene3d.js"] = SCENE3D_JS;
  files["src/layouts/Layout.astro"] = `---
import "../styles/global.css";

interface Props {
  title: string;
  description?: string;
  image?: string;
}

const { title, description, image } = Astro.props;
---

<!doctype html>
<html lang="${escapeAttr(project.settings.lang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    {description && <meta name="description" content={description} />}
    {image && <meta property="og:image" content={image} />}
  </head>
  <body class="antialiased">
    <slot />${interactive ? `\n    <script>\n      import "../scripts/interactions.js";\n    </script>` : ""}${scenes ? `\n    <script>\n      import "../scripts/scene3d.js";\n    </script>` : ""}
  </body>
</html>
`;
  const ac = frameworkComponents(project, "astro");
  for (const [path, code] of ac.files) files[path] = code;
  for (const page of project.pages) files[astroFilePath(page)] = astroPage(project, page, ac);
  files["README.md"] = readme(project, "astro", NPM_START(4321) + "\n\nLe build produit un site statique dans `dist/`.", [
    "`src/pages/**/*.astro` : une page par route.",
    "`src/layouts/Layout.astro` : structure HTML commune et balises SEO.",
    "`src/styles/global.css` : Tailwind, tokens de design (`@theme`), polices et animations.",
    "`public/assets/` : images, polices et fichiers.",
  ]);
  await collectAssets(project, options, files, warns, "public/assets/");
  return files;
}

/* ---------------------------------------------------------------- Solid */

async function exportSolid(project: Project, options: ExportOptions, warns: string[]): Promise<FileMap> {
  const files: FileMap = {};
  files["package.json"] = json({
    name: projectSlug(project.name), version: "0.1.0", private: true, type: "module",
    scripts: { dev: "vite", build: "vite build", preview: "vite preview" },
    dependencies: { ...pick("solid-js", "@solidjs/router", "@solidjs/meta"), ...threeDep(project) },
    devDependencies: pick("vite", "vite-plugin-solid", "tailwindcss", "@tailwindcss/vite"),
  });
  files["vite.config.js"] = `import { defineConfig } from "vite";
import solid from "vite-plugin-solid";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [solid(), tailwindcss()],
});
`;
  files["jsconfig.json"] = json({ compilerOptions: { jsx: "preserve", jsxImportSource: "solid-js", module: "ESNext", moduleResolution: "bundler", target: "ESNext" } });
  files[".gitignore"] = `node_modules\ndist\n`;
  files["index.html"] = `<!doctype html>
<html lang="${escapeAttr(project.settings.lang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>
  <body class="antialiased">
    <div id="root"></div>
    <script type="module" src="/src/index.jsx"></script>
  </body>
</html>
`;
  const interactive = projectHasInteractions(project);
  if (interactive) files["src/interactions.js"] = INTERACTIONS_JS;
  const scenes = projectHasScenes(project);
  if (scenes) files["src/scene3d.js"] = SCENE3D_JS;
  const routes = project.pages.map((p) =>
    `        <Route path={${jsxString(p.path)}} component={lazy(() => import("./pages/${pageComponentName(p)}.jsx"))} />`);
  files["src/index.jsx"] = `import { lazy } from "solid-js";
import { render } from "solid-js/web";
import { Router, Route } from "@solidjs/router";
import { MetaProvider } from "@solidjs/meta";
import "./index.css";
${interactive ? `import "./interactions.js";\n` : ""}${scenes ? `import "./scene3d.js";\n` : ""}
render(
  () => (
    <MetaProvider>
      <Router>
${routes.join("\n")}
      </Router>
    </MetaProvider>
  ),
  document.getElementById("root"),
);
`;
  files["src/index.css"] = tailwindEntryCss(project, { importTailwind: true, assetPrefix: "/assets/" });
  const sc = frameworkComponents(project, "solid");
  for (const [path, code] of sc.files) files[path] = code;
  for (const page of project.pages) files[solidFilePath(page)] = solidPage(project, page, sc);
  files["README.md"] = readme(project, "solid", NPM_START(5173), [
    "`src/pages/*.jsx` : une page par route (JSX Solid + classes Tailwind, `<Title>`/`<Meta>` pour le SEO).",
    "`src/components/*.jsx` : composants liés et sections réutilisées.",
    "`src/index.jsx` : routeur et point d'entrée.",
    "`src/index.css` : Tailwind, tokens de design (`@theme`), polices et animations.",
    "`public/assets/` : images, polices et fichiers.",
  ]);
  await collectAssets(project, options, files, warns, "public/assets/");
  return files;
}

/* -------------------------------------------------------------- Angular */

async function exportAngular(project: Project, options: ExportOptions, warns: string[]): Promise<FileMap> {
  const files: FileMap = {};
  const name = projectSlug(project.name);
  const { "typescript-angular": typescript, ...versions } = TARGET_VERSIONS;
  const ng = (...names: (keyof typeof versions)[]) => Object.fromEntries(names.map((n) => [n, versions[n]]));
  files["package.json"] = json({
    name, version: "0.1.0", private: true,
    scripts: { ng: "ng", start: "ng serve", build: "ng build" },
    dependencies: ng("@angular/common", "@angular/compiler", "@angular/core", "@angular/platform-browser", "@angular/router", "rxjs", "tslib"),
    devDependencies: { ...ng("@angular/build", "@angular/cli", "@angular/compiler-cli", "tailwindcss", "@tailwindcss/postcss", "postcss"), typescript },
  });
  files["angular.json"] = json({
    $schema: "./node_modules/@angular/cli/lib/config/schema.json",
    version: 1,
    cli: { analytics: false },
    newProjectRoot: "projects",
    projects: {
      [name]: {
        projectType: "application",
        root: "",
        sourceRoot: "src",
        prefix: "app",
        architect: {
          build: {
            builder: "@angular/build:application",
            options: {
              browser: "src/main.ts",
              tsConfig: "tsconfig.app.json",
              assets: [{ glob: "**/*", input: "public" }],
              styles: ["src/styles.css"],
            },
            configurations: {
              production: { outputHashing: "all" },
              development: { optimization: false, extractLicenses: false, sourceMap: true },
            },
            defaultConfiguration: "production",
          },
          serve: {
            builder: "@angular/build:dev-server",
            configurations: { production: { buildTarget: `${name}:build:production` }, development: { buildTarget: `${name}:build:development` } },
            defaultConfiguration: "development",
          },
        },
      },
    },
  });
  files["tsconfig.json"] = json({
    compileOnSave: false,
    compilerOptions: {
      strict: true, noImplicitOverride: true, noPropertyAccessFromIndexSignature: true, noImplicitReturns: true,
      noFallthroughCasesInSwitch: true, skipLibCheck: true, isolatedModules: true, experimentalDecorators: true,
      importHelpers: true, target: "ES2022", module: "preserve",
    },
    angularCompilerOptions: { strictInjectionParameters: true, strictInputAccessModifiers: true, strictTemplates: true },
  });
  files["tsconfig.app.json"] = json({ extends: "./tsconfig.json", compilerOptions: { outDir: "./out-tsc/app", types: [] }, include: ["src/**/*.ts"] });
  files[".postcssrc.json"] = json({ plugins: { "@tailwindcss/postcss": {} } });
  files[".gitignore"] = `node_modules\ndist\n.angular\n`;
  const interactive = projectHasInteractions(project);
  if (interactive) files["public/sf-interactions.js"] = INTERACTIONS_JS;
  const scenes = projectHasScenes(project);
  if (scenes) files["public/sf-scene3d.js"] = SCENE3D_JS;
  const home = project.pages.find((p) => p.isHome) ?? project.pages[0]!;
  files["src/index.html"] = `<!doctype html>
<html lang="${escapeAttr(project.settings.lang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeText(home.seo.title || project.name)}</title>
    <base href="/" />${interactive ? `\n    <script src="/sf-interactions.js" defer></script>` : ""}${scenes ? `\n    <script type="importmap">${threeImportMap()}</script>\n    <script type="module" src="/sf-scene3d.js"></script>` : ""}
  </head>
  <body class="antialiased">
    <app-root></app-root>
  </body>
</html>
`;
  files["src/main.ts"] = `import { bootstrapApplication } from "@angular/platform-browser";
import { provideRouter, withInMemoryScrolling } from "@angular/router";
import { App } from "./app/app";
import { routes } from "./app/app.routes";

bootstrapApplication(App, {
  providers: [provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: "top" }))],
}).catch((err) => console.error(err));
`;
  files["src/app/app.ts"] = `import { Component } from "@angular/core";
import { RouterOutlet } from "@angular/router";

@Component({
  selector: "app-root",
  imports: [RouterOutlet],
  template: "<router-outlet />",
})
export class App {}
`;
  const routes = project.pages.map((p) => {
    const file = angularPageBase(p).replace(/^src\/app\//, "./");
    return `  {\n    path: ${jsxString(p.path.replace(/^\/+/, ""))},\n    pathMatch: "full",\n    title: ${jsxString(p.seo.title || p.name)},\n    loadComponent: () => import(${jsxString(file)}).then((m) => m.${pageComponentName(p)}),\n  },`;
  });
  files["src/app/app.routes.ts"] = `import type { Routes } from "@angular/router";\n\nexport const routes: Routes = [\n${routes.join("\n")}\n];\n`;
  files["src/styles.css"] = tailwindEntryCss(project, { importTailwind: true, assetPrefix: "/assets/" });
  for (const page of project.pages) {
    const { ts, html } = angularPage(project, page);
    files[`${angularPageBase(page)}.ts`] = ts;
    files[`${angularPageBase(page)}.html`] = html;
  }
  files["README.md"] = readme(project, "angular", "```bash\nnpm install\nnpm start\n```\n\nPuis ouvrir http://localhost:4200. Version de production : `npm run build` (dans `dist/`).", [
    "`src/app/pages/*.page.ts|html` : une page par route (composants autonomes + classes Tailwind).",
    "`src/app/app.routes.ts` : routes et titres des pages.",
    "`src/styles.css` : Tailwind, tokens de design (`@theme`), polices et animations.",
    "`public/assets/` : images, polices et fichiers.",
    "Les composants liés sont écrits directement dans chaque page.",
  ]);
  await collectAssets(project, options, files, warns, "public/assets/");
  return files;
}

/* ---------------------------------------------------------------- entry */

export async function exportProject(project: Project, target: CodeTarget, options: ExportOptions): Promise<ExportResult> {
  if (target === "react-tailwind") return exportNextProject(project, options);
  const warns = warnings(project, target);
  const files =
    target === "react-css" ? await exportReactCss(project, options, warns)
    : target === "html-tailwind" ? await exportHtml(project, "tailwind", options, warns)
    : target === "html-css" ? await exportHtml(project, "css", options, warns)
    : target === "vue" ? await exportVue(project, options, warns)
    : target === "svelte" ? await exportSvelte(project, options, warns)
    : target === "solid" ? await exportSolid(project, options, warns)
    : target === "angular" ? await exportAngular(project, options, warns)
    : await exportAstro(project, options, warns);
  files["design/design.json"] = json(exportProjectJson(project, options.generator));
  return { files, warnings: warns };
}
