import { z } from "zod";
import { forgetProject } from "@/lib/server/access";
import { deleteProjectForms } from "@/lib/server/forms";
import { forgetProjectLinks } from "@/lib/server/public-links";
import { deleteProjectPublish } from "@/lib/server/publish";
import { notifySaved } from "@/lib/server/presence";
import { handle, json, readJsonBody } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";
import { NotFoundError } from "@studioflow/storage";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const project = await repo().get(id);
    if (!project) throw new NotFoundError("Projet introuvable");
    // ?meta=1: cheap polling used to pick up changes made elsewhere (Claude Code via MCP).
    if (new URL(req.url).searchParams.get("meta") === "1") return json({ updatedAt: project.updatedAt });
    return json(project);
  });
}

const zSave = z.object({ project: z.record(z.string(), z.unknown()), expectedUpdatedAt: z.string().optional() });

export async function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const body = zSave.parse(await readJsonBody(req));
    if (body.project.id !== id) return json({ error: "Identifiant incohérent" }, { status: 400 });
    const saved = await repo().save(body.project as never, { expectedUpdatedAt: body.expectedUpdatedAt });
    // Other people editing this project reload it right away.
    notifySaved(id, saved.updatedAt, req.headers.get("x-sf-client"));
    return json({ updatedAt: saved.updatedAt });
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    await repo().delete(id);
    await forgetProject(id);
    await deleteProjectForms(id);
    await forgetProjectLinks(id);
    await deleteProjectPublish(id);
    return new Response(null, { status: 204 });
  });
}
