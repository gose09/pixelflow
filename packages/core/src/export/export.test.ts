import { describe, expect, it } from "vitest";
import { createProject } from "../model/factory";
import { addPage, insertFragment } from "../model/operations";
import { getTemplate } from "../templates/library";
import { exportNextProject, zipFiles } from "./next-project";
import { importProjectJson } from "./json";

describe("Next.js export", () => {
  it("produces a complete project with components, pages, assets and design.json", async () => {
    const project = createProject("Mon Site");
    const home = project.pages[0]!;
    for (const id of ["navbar", "hero-centered", "features", "footer"]) insertFragment(home, home.rootId, 99, getTemplate(id)!.create());
    const about = addPage(project, "About");
    for (const id of ["navbar", "faq", "gallery", "footer"]) insertFragment(about, about.rootId, 99, getTemplate(id)!.create());
    project.assets.push({ id: "a1", name: "Logo", folder: "", fileName: "logo.png", mime: "image/png", size: 3, kind: "image", createdAt: "" });

    const { files, warnings } = await exportNextProject(project, { readAsset: async () => new Uint8Array([1, 2, 3]) });
    expect(Object.keys(files).sort()).toEqual([
      ".gitignore", "CLAUDE.md", "README.md", "app/about/page.tsx", "app/globals.css", "app/layout.tsx", "app/page.tsx",
      "components/FAQ.tsx", "components/Features.tsx", "components/Footer.tsx", "components/Gallery.tsx", "components/Hero.tsx", "components/Navbar.tsx",
      "design/design.json", "next.config.ts", "package.json", "postcss.config.mjs", "public/assets/logo.png",
      "public/assets/placeholder.svg", "public/sf-interactions.js", "tsconfig.json",
    ]);
    expect(warnings).toEqual([]);
    const page = files["app/page.tsx"] as string;
    expect(page).toContain(`import Navbar from "@/components/Navbar";`);
    expect(page).toContain("<Navbar />");
    expect(page).toContain("export const metadata: Metadata");
    expect(files["app/globals.css"]).toContain("--color-primary: #2563eb;");
    expect(JSON.parse(files["package.json"] as string).dependencies["lucide-react"]).toBeDefined();
    const reimported = importProjectJson(JSON.parse(files["design/design.json"] as string));
    expect(reimported).toEqual(project);
    const zip = await zipFiles(files);
    expect(zip.byteLength).toBeGreaterThan(1000);
  });
});
