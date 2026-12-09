import { describe, expect, it } from "vitest";
import { generatePageFiles, TARGETS } from "../codegen";
import { exportProject } from "../export/targets";
import { exportNextProject } from "../export/next-project";
import { createProject } from "./factory";
import { insertFragment } from "./operations";
import { getTemplate } from "../templates/library";
import { projectHasScenes, SCENE3D_JS } from "./scene3d";

function sample() {
  const project = createProject("Relief");
  const home = project.pages[0]!;
  for (const id of ["hero-3d", "scene-3d"]) insertFragment(home, home.rootId, 99, getTemplate(id)!.create());
  return project;
}

describe("3D scenes", () => {
  it("are plain data attributes in the generated code", () => {
    const project = sample();
    const home = project.pages[0]!;
    expect(projectHasScenes(project)).toBe(true);
    const code = generatePageFiles(project, home, "react-tailwind")[0]!.code;
    expect(code).toContain('data-sf-3d="knot" data-sf-3d-color="#7c3aed" data-sf-3d-spin="1"');
    expect(code).toContain('data-sf-3d="torus"');
    // The full round trip of the hero-3d / scene-3d blocks is covered by parser/sync.test.ts.
  });

  it("ships the three.js runtime with every output language", async () => {
    const project = sample();
    const readAsset = async () => new Uint8Array([1]);
    const next = await exportNextProject(project, { readAsset });
    expect(JSON.parse(next.files["package.json"] as string).dependencies.three).toMatch(/^\^0\./);
    expect(next.files["app/layout.tsx"]).toContain("<Scenes3D />");
    expect(next.files["app/sf-scene3d.js"]).toBe(SCENE3D_JS);
    for (const t of TARGETS) {
      const { files } = await exportProject(project, t.id, { readAsset });
      const all = Object.values(files).filter((f) => typeof f === "string").join("\n");
      expect(all, t.id).toContain('import * as THREE from "three"');
      if (t.id.startsWith("html") || t.id === "angular") expect(all, t.id).toContain('<script type="importmap">');
      else expect(all, t.id).toContain('"three": "^0.');
    }
  });
});
