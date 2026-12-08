import { describe, expect, it } from "vitest";
import { createProject } from "../model/factory";
import { SITE_TOOLS, runSiteTool, siteToolJsonSchema } from "./tools";

const PAGE = `import { Star } from "lucide-react";

export default function About() {
  return (
    <main className="min-h-screen bg-white">
      {/* Hero */}
      <section className="px-6 py-24 max-md:py-12">
        <h1 className="text-5xl font-bold">À propos</h1>
        <Star className="size-5" />
      </section>
    </main>
  );
}`;

describe("site tools", () => {
  it("exposes object JSON schemas", () => {
    for (const t of SITE_TOOLS) {
      const s = siteToolJsonSchema(t);
      expect(s.type).toBe("object");
      expect(s).not.toHaveProperty("$schema");
    }
  });

  it("creates a page with code and SEO, then reads it back", () => {
    const p = createProject("Test");
    const r = runSiteTool(p, "create_page", { name: "À propos", code: PAGE, seoTitle: "À propos" });
    expect(r.ok).toBe(true);
    expect(p.pages).toHaveLength(2);
    const page = p.pages[1]!;
    expect(page.path).toBe("/a-propos");
    expect(page.seo.title).toBe("À propos");
    const read = JSON.parse(runSiteTool(p, "read_page", { page: "/a-propos" }).text);
    expect(read.code).toContain("<h1");
    expect(read.code).toContain("Star");
  });

  it("refuses code out of the visual scope without touching the page", () => {
    const p = createProject("Test");
    const before = JSON.stringify(p.pages[0]);
    const bad = runSiteTool(p, "write_page", { page: "/", code: PAGE.replace("<h1", "<h1 onClick={go}") });
    expect(bad.ok).toBe(false);
    expect(JSON.stringify(p.pages[0])).toBe(before);
    const syntax = runSiteTool(p, "write_page", { page: "Home", code: "export default function (" });
    expect(syntax.ok).toBe(false);
    expect(syntax.text).toMatch(/syntaxe/);
  });

  it("validates input, adds blocks and tokens, updates pages", () => {
    const p = createProject("Test");
    expect(runSiteTool(p, "write_page", { page: "/" }).ok).toBe(false);
    expect(runSiteTool(p, "nope", {}).ok).toBe(false);
    expect(runSiteTool(p, "add_section", { page: "/", block: "hero-centered" }).ok).toBe(true);
    expect(Object.keys(p.pages[0]!.nodes).length).toBeGreaterThan(3);
    expect(runSiteTool(p, "set_design_tokens", { colors: { brand: "#ff0066" } }).ok).toBe(true);
    expect(p.tokens.colors.brand).toBe("#ff0066");
    runSiteTool(p, "create_page", { name: "Blog" });
    expect(runSiteTool(p, "update_page", { page: "Blog", path: "/journal", seoDescription: "Nos articles" }).ok).toBe(true);
    expect(p.pages[1]!.path).toBe("/journal");
    expect(runSiteTool(p, "delete_page", { page: "/journal" }).ok).toBe(true);
    expect(runSiteTool(p, "delete_page", { page: "/" }).ok).toBe(false);
  });
});

describe("page presets", async () => {
  const { PAGE_PRESETS, applyPagePreset } = await import("../templates/library");
  const { addPage } = await import("../model/operations");
  it("builds every preset into a valid page", async () => {
    const { checkTreeIntegrity } = await import("../model/tree");
    for (const preset of PAGE_PRESETS) {
      const p = createProject("T");
      const page = addPage(p, preset.label);
      applyPagePreset(page, preset.id);
      expect(page.nodes[page.rootId]!.children).toHaveLength(preset.blocks.length);
      expect(checkTreeIntegrity(page.nodes, page.rootId)).toEqual([]);
    }
  });
});
