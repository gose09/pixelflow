import { describe, expect, it } from "vitest";
import { generatePageFiles, nodeCssRules, cssThemeContext, TARGETS, relativeUrlResolver } from "../codegen";
import { createProject } from "../model/factory";
import { addPage, insertFragment } from "../model/operations";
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
    for (const t of ["vue", "svelte", "astro", "html-css"] as const) {
      const code = generatePageFiles(project, home, t)[0]!.code;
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
});
