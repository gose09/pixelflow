import { describe, expect, it } from "vitest";
import { generatePageFiles } from "../codegen";
import { createProject } from "../model/factory";
import { zProject } from "../model/schema";
import { exportProject } from "../export/targets";
import { SITE_TEMPLATES, createProjectFromTemplate } from "./sites";

describe("site templates", () => {
  it("every template makes a valid multi-page project", async () => {
    for (const t of SITE_TEMPLATES) {
      const p = createProjectFromTemplate("Mon site", t.id, createProject("Mon site"));
      expect(zProject.safeParse(p).success, t.id).toBe(true);
      expect(p.pages.length).toBe(t.pages.length);
      expect(p.pages.filter((pg) => pg.isHome)).toHaveLength(1);
      expect(p.tokens.colors.primary).toBe(t.colors.primary);
      const { warnings } = await exportProject(p, "vue", { readAsset: async () => new Uint8Array([1]) });
      expect(warnings).toEqual([]);
    }
  });

  it("adapts texts and links the navigation to the pages", () => {
    const p = createProjectFromTemplate("Chez Léon", "restaurant", createProject("Chez Léon"));
    const code = generatePageFiles(p, p.pages[0]!, "react-tailwind").map((f) => f.code).join("\n");
    expect(code).toContain("Le Bistrot");
    expect(code).not.toContain("Marque");
    expect(code).toContain('href="/carte"');
    expect(code).toContain('href="/reserver"');
    expect(p.tokens.fonts.sans).toContain("serif");
  });
});
