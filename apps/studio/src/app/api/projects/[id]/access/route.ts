import { ID_RE } from "@studioflow/core";
import { z } from "zod";
import { projectMembers, setProjectAccess } from "@/lib/server/access";
import { loadUsers, publicUser } from "@/lib/server/auth";
import { HttpError, handle, json, readJsonBody, requireUser } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";
import { PROJECT_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Team only (client accounts are refused by the guard): who among the clients reaches this project. */
async function team(req: Request) {
  const me = await requireUser(req);
  if (me?.role === "client") throw new HttpError(403, "Accès réservé à l’équipe");
}

async function members(id: string) {
  const roles = await projectMembers(id);
  const clients = (await loadUsers()).filter((u) => u.role === "client");
  return { clients: clients.map((u) => ({ ...publicUser(u), access: roles[u.id] ?? null })) };
}

export async function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    await team(req);
    const { id } = await params;
    if (!ID_RE.test(id)) throw new HttpError(404, "Projet introuvable");
    return json(await members(id));
  });
}

const zBody = z.object({ userId: z.string().max(64), access: z.enum(PROJECT_ROLES).nullable() });

export async function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    await team(req);
    const { id } = await params;
    if (!ID_RE.test(id) || !(await repo().get(id))) throw new HttpError(404, "Projet introuvable");
    const body = zBody.parse(await readJsonBody(req, 4096));
    const user = (await loadUsers()).find((u) => u.id === body.userId);
    if (!user) throw new HttpError(404, "Compte introuvable");
    if (user.role !== "client") throw new HttpError(400, "Les administrateurs et éditeurs ont déjà accès à tous les projets");
    await setProjectAccess(id, user.id, body.access);
    return json(await members(id));
  });
}
