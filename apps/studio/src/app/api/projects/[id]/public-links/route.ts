import { ID_RE } from "@studioflow/core";
import { z } from "zod";
import { HttpError, handle, json, readJsonBody, requireUser } from "@/lib/server/http";
import { LINK_TOKEN_RE, createLink, listLinks, revokeLink } from "@/lib/server/public-links";
import { repo } from "@/lib/server/repo";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Team only (client accounts are refused by the guard as well). */
async function team(req: Request, params: Ctx["params"]) {
  const me = await requireUser(req);
  if (me?.role === "client") throw new HttpError(403, "Accès réservé à l’équipe");
  const { id } = await params;
  if (!ID_RE.test(id) || !(await repo().get(id))) throw new HttpError(404, "Projet introuvable");
  return { me, id };
}

export async function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await team(req, params);
    return json({ links: await listLinks(id) });
  });
}

const zCreate = z.object({ days: z.number().int().min(1).max(365).nullable(), label: z.string().trim().max(60).optional() });

export async function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { me, id } = await team(req, params);
    const body = zCreate.parse(await readJsonBody(req, 4096));
    const link = await createLink({ projectId: id, days: body.days, label: body.label || undefined, createdBy: me?.id });
    return json({ link, links: await listLinks(id) }, { status: 201 });
  });
}

const zDelete = z.object({ token: z.string().regex(LINK_TOKEN_RE) });

export async function DELETE(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await team(req, params);
    const { token } = zDelete.parse(await readJsonBody(req, 4096));
    await revokeLink(id, token);
    return json({ links: await listLinks(id) });
  });
}
