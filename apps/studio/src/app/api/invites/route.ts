import { ID_RE } from "@studioflow/core";
import { PROJECT_ROLES } from "@/lib/roles";
import { repo } from "@/lib/server/repo";
import { z } from "zod";
import { ROLES } from "@/lib/server/auth";
import { handle, json, readJsonBody, requireAdmin } from "@/lib/server/http";
import { createInvite, listInvites } from "@/lib/server/invites";

export const dynamic = "force-dynamic";

/** Pending invitation links (admins). */
export async function GET(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin(req);
    if (!admin) return json({ invites: [] });
    return json({ invites: await listInvites() });
  });
}

const zBody = z.object({
  role: z.enum(ROLES).default("editor"),
  name: z.string().trim().max(60).optional(),
  days: z.number().int().min(1).max(30).default(7),
  project: z.object({ id: z.string().regex(ID_RE), access: z.enum(PROJECT_ROLES) }).optional(),
});

/** Create a single-use link. The token is returned once: only its hash is stored. */
export async function POST(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin(req);
    if (!admin) return json({ error: "Crée d'abord le compte administrateur." }, { status: 400 });
    const body = zBody.parse(await readJsonBody(req));
    if (body.project && !(await repo().get(body.project.id))) return json({ error: "Projet introuvable" }, { status: 404 });
    const { invite, token } = await createInvite({ role: body.role, name: body.name || undefined, project: body.project, days: body.days, createdBy: admin.id });
    return json({ invite, token }, { status: 201 });
  });
}
