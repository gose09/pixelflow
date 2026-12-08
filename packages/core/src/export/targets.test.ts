import { describe, expect, it } from "vitest";
import { generatePageFiles, nodeCssRules, cssThemeContext, TARGETS, relativeUrlResolver } from "../codegen";
import { createProject } from "../model/factory";
import { addVariant, createComponentFromNode, insertInstance, reconcileComponents, setInstanceVariant } from "../model/components";
import { addPage, insertFragment, setProp, setStyle } from "../model/operations";
import { getTemplate } from "../templates/library";
import { exportProject } from "./targets";

function sample() {
  const project = createProject("Mon Site");
  const home = project.pages[0]!;
  for (const id of ["navbar", "hero-centered", "features", "footer"]) insertFragment(home, home.rootId, 99, getTemplate(id)!.create());
  const about = addPage(project, "About");
  for (const id of ["navbar", "faq"]) insertFragment(about, about.rootId, 99, getTemplate(id)!.create());
  const text = Object.values(home.nodes).find((n) => n.type === "text")!;
  text.props.text = "Prix {1 < 2} & co";
  return project;
}
const readAsset = async () => new Uint8Array([1]);

describe("output languages", () => {
  it("exports a complete project for every target", async () => {
    const project = sample();
    const expected: Record<string, string[]> = {
      "react-css": ["app/page.tsx", "app/page.module.css", "app/about/page.tsx", "app/globals.css", "app/layout.tsx", "package.json"],
      "html-tailwind": ["index.html", "about/index.html", "styles/site.css"],
      "html-css": ["index.html", "about/index.html", "styles/index.css", "styles/about.css", "styles/site.css"],
      vue: ["src/pages/HomePage.vue", "src/pages/AboutPage.vue", "src/router.js", "src/main.js", "index.html", "vite.config.js"],
      svelte: ["src/routes/+page.svelte", "src/routes/about/+page.svelte", "src/routes/+layout.svelte", "svelte.config.js"],
      astro: ["src/pages/index.astro", "src/pages/about.astro", "src/layouts/Layout.astro", "astro.config.mjs"],
      solid: ["src/pages/HomePage.jsx", "src/pages/AboutPage.jsx", "src/index.jsx", "index.html", "vite.config.js"],
      angular: ["src/app/pages/home.page.ts", "src/app/pages/home.page.html", "src/app/pages/about.page.ts", "src/app/app.routes.ts", "src/main.ts", "angular.json", ".postcssrc.json"],
    };
    for (const t of TARGETS) {
      const { files, warnings } = await exportProject(project, t.id, { readAsset });
      expect(warnings).toEqual([]);
      expect(files["design/design.json"]).toBeDefined();
      expect(files["README.md"]).toBeDefined();
      for (const f of expected[t.id] ?? []) expect(Object.keys(files), `${t.id}: ${f}`).toContain(f);
    }
  });

  it("escapes braces and markup for template languages", async () => {
    const project = sample();
    const home = project.pages[0]!;
    for (const t of ["vue", "svelte", "astro", "html-css", "solid", "angular"] as const) {
      const code = generatePageFiles(project, home, t).map((f) => f.code).join("\n");
      expect(code, t).toContain("Prix &#123;1 &lt; 2&#125; &amp; co");
      expect(code, t).not.toContain("{1 <");
      expect(code, t).toContain("<svg");
      expect(code, t).not.toMatch(/className=|htmlFor=/);
    }
  });

  it("uses relative URLs in static HTML", () => {
    const project = sample();
    const about = project.pages[1]!;
    const resolve = relativeUrlResolver(project, about);
    expect(resolve("/assets/a.png")).toBe("../assets/a.png");
    expect(resolve("/")).toBe("../index.html");
    expect(resolve("/about#faq")).toBe("../about/index.html#faq");
    expect(resolve("https://example.com")).toBe("https://example.com");
    const html = generatePageFiles(project, about, "html-css")[0]!.code;
    expect(html).toContain(`href="../styles/site.css"`);
    expect(html).toContain(`href="../styles/about.css"`);
  });

  it("plain CSS mirrors Tailwind: tokens, breakpoints, kept leading", () => {
    const project = sample();
    const node = Object.values(project.pages[0]!.nodes).find((n) => n.type === "heading")!;
    node.style = { fontSize: "6xl", lineHeight: "tight", color: "primary" };
    node.responsive = { mobile: { fontSize: "4xl" } };
    const css = nodeCssRules(node, ".t", project.breakpoints, cssThemeContext(project)).join("\n");
    expect(css).toContain("color: var(--color-primary);");
    expect(css).toMatch(/@media \(width < 768px\) \{\n  \.t \{\n    font-size: [^;]+;\n    line-height: 1\.25;/);
  });

  it("React + CSS Modules keeps animation keyframes in the module", () => {
    const project = sample();
    const home = project.pages[0]!;
    const n = Object.values(home.nodes).find((x) => x.type === "heading")!;
    n.animation = { preset: "slide-up", trigger: "load", duration: 500, delay: 0, easing: "ease-out", iterations: 1 } as never;
    const [tsx, css] = generatePageFiles(project, home, "react-css");
    expect(tsx!.code).toContain(`import styles from "./page.module.css";`);
    expect(tsx!.code).toMatch(/className=\{styles\.\w+\}/);
    expect(css!.code).toContain("@keyframes sf-slide-up");
    expect(css!.code).toContain("animation: sf-slide-up 500ms");
  });

  it("custom code pages are only available in React + Tailwind", async () => {
    const project = sample();
    project.pages[1]!.codeOverride = { code: "export default function P() { return <div className=\"p-4\" />; }", reason: "x" } as never;
    const { files, warnings } = await exportProject(project, "vue", { readAsset });
    expect(files["src/pages/AboutPage.vue"]).toContain("<!--");
    expect(warnings[0]).toContain("About");
  });

  it("writes components as separate files for Vue, Svelte and Astro", async () => {
    const project = sample();
    const home = project.pages[0]!;
    // A linked component with a text prop and a variant, used twice with different content.
    const btn = getTemplate("button")!.create();
    btn.nodes[btn.rootId]!.name = "Bouton";
    const btnId = insertFragment(home, home.rootId, 99, btn);
    const componentId = createComponentFromNode(project, home, btnId, "Bouton principal");
    const variantId = addVariant(project, componentId, "Sombre");
    const copy = insertInstance(project, home, componentId, home.rootId, 99);
    setInstanceVariant(project, home, copy, variantId);
    setStyle(home, copy, { kind: "base" }, "backgroundColor", "zinc-900");
    reconcileComponents(project, home.id);
    setProp(home, copy, "text", "Autre libellé");

    const expectations = {
      vue: { file: "src/components/BoutonPrincipal.vue", page: "src/pages/HomePage.vue", imp: `import BoutonPrincipal from "../components/BoutonPrincipal.vue";`, prop: `boutonLabel: { type: String, default: "Découvrir nos services" }`, use: `{{ boutonLabel }}`, cls: `:class="variantClasses.bouton[variant]"` },
      svelte: { file: "src/lib/components/BoutonPrincipal.svelte", page: "src/routes/+page.svelte", imp: `import BoutonPrincipal from "$lib/components/BoutonPrincipal.svelte";`, prop: `let { boutonLabel = "Découvrir nos services", variant = "default" } = $props();`, use: `{boutonLabel}`, cls: `class={variantClasses.bouton[variant]}` },
      astro: { file: "src/components/BoutonPrincipal.astro", page: "src/pages/index.astro", imp: `import BoutonPrincipal from "../components/BoutonPrincipal.astro";`, prop: `const { boutonLabel = "Découvrir nos services", variant = "default" } = Astro.props;`, use: `{boutonLabel}`, cls: `class={variantClasses.bouton[variant]}` },
    } as const;
    for (const [t, e] of Object.entries(expectations)) {
      const { files } = await exportProject(project, t as never, { readAsset });
      const comp = files[e.file] as string;
      expect(comp, t).toContain(e.prop);
      expect(comp, t).toContain(e.use);
      expect(comp, t).toContain(e.cls);
      expect(comp, t).toContain(`"sombre": "`);
      const page = files[e.page] as string;
      expect(page, t).toContain(e.imp);
      expect(page, t).toContain(`<BoutonPrincipal />`);
      expect(page, t).toContain(`<BoutonPrincipal boutonLabel="Autre libellé" variant="sombre" />`);
      expect(page, t).toMatch(/<Navbar \/>/);
      expect(Object.keys(files).some((f) => f.endsWith(`/Navbar.${t}`)), t).toBe(true);
      if (t === "astro") expect(files["src/pages/about.astro"]).toMatch(/import Navbar2? from "\.\.\/components\/Navbar2?\.astro";/);
      const view = generatePageFiles(project, home, t as never).map((f) => f.path);
      expect(view, t).toContain(e.file);
    }
  });

  it("Solid uses JSX with class, Angular escapes @ and wires routes", async () => {
    const project = sample();
    const home = project.pages[0]!;
    home.seo.description = "Bienvenue @ici";
    const text = Object.values(home.nodes).find((n) => n.type === "text" && n.props.text !== "Prix {1 < 2} & co")!;
    text.props.text = "Écrire à contact@site.fr";
    const solid = generatePageFiles(project, home, "solid").map((f) => f.code).join("\n");
    expect(solid).toContain('import { Meta, Title } from "@solidjs/meta";');
    expect(solid).toContain('<Meta name="description" content={"Bienvenue @ici"} />');
    expect(solid).toMatch(/<main class="/);
    const ng = await exportProject(project, "angular", { readAsset });
    expect(ng.files["src/app/pages/home.page.html"]).toContain("contact&#64;site.fr");
    expect(ng.files["src/app/pages/home.page.ts"]).toContain('inject(Meta).updateTag({ name: "description", content: "Bienvenue @ici" })');
    expect(ng.files["src/app/app.routes.ts"]).toContain('path: "about"');
    expect(ng.files["src/app/app.routes.ts"]).toContain(".then((m) => m.AboutPage)");
  });
});
