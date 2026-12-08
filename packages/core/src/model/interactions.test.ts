import { describe, expect, it } from "vitest";
import { generatePageCode, generatePageFiles } from "../codegen";
import { exportProject } from "../export/targets";
import { syncCodeToPage } from "../parser/sync";
import { getTemplate } from "../templates/library";
import { createProject } from "./factory";
import { ensureElementId, pageHasInteractions, projectHasInteractions, INTERACTIONS_JS } from "./interactions";
import { insertFragment } from "./operations";

function setup() {
  const project = createProject("Interactions");
  const page = project.pages[0]!;
  insertFragment(page, page.rootId, 99, getTemplate("button")!.create());
  insertFragment(page, page.rootId, 99, getTemplate("paragraph")!.create());
  const button = Object.values(page.nodes).find((n) => n.type === "button")!;
  const text = Object.values(page.nodes).find((n) => n.type === "text")!;
  text.name = "Détails cachés";
  const id = ensureElementId(page, text.id);
  button.props.clickAction = "toggle";
  button.props.clickTarget = id;
  text.props.hidden = "true";
  return { project, page, button, text, id };
}

describe("click interactions", () => {
  it("creates readable, unique element ids", () => {
    const { page, text, id } = setup();
    expect(id).toBe("details-caches");
    expect(ensureElementId(page, text.id)).toBe(id);
    const other = Object.values(page.nodes).find((n) => n.type === "button")!;
    other.name = "Détails cachés";
    expect(ensureElementId(page, other.id)).toBe("details-caches-2");
  });

  it("round-trips through the React code", () => {
    const { project, page } = setup();
    const code = generatePageCode(project, page);
    expect(code).toContain(`data-sf-action="toggle" data-sf-target="details-caches"`);
    expect(code).toMatch(/<p [^>]*id="details-caches" hidden/);
    const outcome = syncCodeToPage(project, page, code);
    expect(outcome.kind).toBe("applied");
    if (outcome.kind !== "applied") return;
    expect(generatePageCode(project, outcome.page)).toBe(code);
    const b = Object.values(outcome.page.nodes).find((n) => n.type === "button")!;
    expect(b.props).toMatchObject({ clickAction: "toggle", clickTarget: "details-caches" });
  });

  it("ships the runtime in every language only when used", async () => {
    const { project, page } = setup();
    expect(pageHasInteractions(page)).toBe(true);
    const where: Record<string, string> = {
      "react-tailwind": "public/sf-interactions.js", "react-css": "public/sf-interactions.js", "html-tailwind": "scripts/interactions.js",
      "html-css": "scripts/interactions.js", vue: "src/interactions.js", svelte: "src/lib/interactions.js", astro: "src/scripts/interactions.js",
    };
    for (const [target, file] of Object.entries(where)) {
      const { files } = await exportProject(project, target as never, { readAsset: async () => null });
      expect(files[file], target).toBe(INTERACTIONS_JS);
      expect(generatePageFiles(project, page, target as never).map((f) => f.path), target).toContain(file);
    }
    const { files } = await exportProject(project, "react-tailwind", { readAsset: async () => null });
    expect(files["app/layout.tsx"]).toContain(`<Script src="/sf-interactions.js" strategy="afterInteractive" />`);
    expect(generatePageFiles(project, page, "html-css")[0]!.code).toContain(`<script src="./scripts/interactions.js" defer></script>`);
    expect(generatePageFiles(project, page, "vue")[0]!.code).toContain(`data-sf-action="toggle" data-sf-target="details-caches"`);

    for (const n of Object.values(page.nodes)) delete n.props.clickAction;
    expect(projectHasInteractions(project)).toBe(false);
    const plain = await exportProject(project, "vue", { readAsset: async () => null });
    expect(plain.files["src/interactions.js"]).toBeUndefined();
    expect(plain.files["src/main.js"]).not.toContain("interactions");
  });
});
