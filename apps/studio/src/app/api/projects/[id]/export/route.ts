import { exportProject, exportProjectJson, isCodeTarget, zipFiles } from "@studioflow/core";
import { NotFoundError } from "@studioflow/storage";
import { handle, json } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";

type Ctx = { params: Promise<{ id: string }> };

function fileSlug(name: string) {
  return name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
}

export async function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const url = new URL(req.url);
    const format = url.searchParams.get("format") ?? "zip";
    const t = url.searchParams.get("target");
    const target = isCodeTarget(t) ? t : "react-tailwind";
    const project = await repo().get(id);
    if (!project) throw new NotFoundError("Projet introuvable");
    const slug = fileSlug(project.name);
    if (format === "json") {
      return new Response(JSON.stringify(exportProjectJson(project), null, 2), {
        headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${slug}.studioflow.json"` },
      });
    }
    if (format === "report") {
      const { files, warnings } = await exportProject(project, target, { readAsset: (f) => repo().readAsset(id, f) });
      return json({ files: Object.keys(files).sort(), warnings });
    }
    const { files } = await exportProject(project, target, { readAsset: (f) => repo().readAsset(id, f) });
    const name = target === "react-tailwind" ? slug : `${slug}-${target}`;
    const zip = await zipFiles(files, name);
    return new Response(zip as unknown as BodyInit, {
      headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${name}.zip"` },
    });
  });
}
