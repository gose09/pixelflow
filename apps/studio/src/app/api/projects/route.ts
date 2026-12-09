import { createProject, createProjectFromTemplate, deepClone, getSiteTemplate, importProjectJson } from "@studioflow/core";
import { NotFoundError } from "@studioflow/storage";
import { z } from "zod";
import { sharedProjects } from "@/lib/server/access";
import { handle, json, readJsonBody, requireUser } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";

export async function GET(req: Request) {
  return handle(async () => {
    const me = await requireUser(req);
    const all = await repo().list();
    if (me?.role !== "client") return json(all);
    // Client accounts: only the projects shared with them, with their role.
    const shared = await sharedProjects(me.id);
    return json(all.filter((p) => shared[p.id]).map((p) => ({ ...p, access: shared[p.id], template: undefined })));
  });
}

const zCreate = z.union([
  z.object({ name: z.string().trim().min(1).max(120), template: z.string().max(40).optional(), from: z.string().max(80).optional() }),
  z.object({ import: z.unknown() }),
]);

export async function POST(req: Request) {
  return handle(async () => {
    const body = zCreate.parse(await readJsonBody(req));
    let project;
    if ("import" in body) {
      const imported = importProjectJson(body.import);
      // Imported documents get a fresh id so they never overwrite an existing project.
      project = { ...imported, id: createProject("x").id, name: `${imported.name}` };
    } else if (body.template) {
      if (!getSiteTemplate(body.template)) return json({ error: "Modèle de site inconnu" }, { status: 400 });
      project = createProjectFromTemplate(body.name, body.template, createProject(body.name));
    } else if (body.from) {
      // A copy of one of the user's own projects marked as a template.
      const source = await repo().get(body.from);
      if (!source?.settings.template) throw new NotFoundError("Modèle introuvable");
      const fresh = createProject(body.name);
      project = { ...deepClone(source), id: fresh.id, name: body.name, createdAt: fresh.createdAt, updatedAt: fresh.updatedAt, settings: { ...source.settings, template: undefined, library: undefined } };
    } else {
      project = createProject(body.name);
    }
    return json(await repo().create(project), { status: 201 });
  });
}
