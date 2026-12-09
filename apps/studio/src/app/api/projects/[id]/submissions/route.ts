import { ID_RE } from "@studioflow/core";
import { z } from "zod";
import { deleteSubmissions, listSubmissions, readFormsConfig, submissionsCsv, validWebhook, writeFormsConfig } from "@/lib/server/forms";
import { HttpError, handle, json, readJsonBody, requireUser } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

async function projectId(params: Ctx["params"]) {
  const { id } = await params;
  if (!ID_RE.test(id) || !(await repo().get(id))) throw new HttpError(404, "Projet introuvable");
  return id;
}

/** Answers of the project's forms (newest first), `?format=csv` to download them. */
export async function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const me = await requireUser(req);
    const id = await projectId(params);
    const subs = (await listSubmissions(id)).reverse();
    if (new URL(req.url).searchParams.get("format") === "csv") {
      return new Response(submissionsCsv(subs), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="reponses-${id}.csv"`, "Cache-Control": "no-store" },
      });
    }
    // The webhook is the team's business (it may hold a secret URL).
    const config = me?.role === "client" ? {} : await readFormsConfig(id);
    return json({ submissions: subs, webhook: config.webhook ?? null });
  });
}

const zDelete = z.object({ ids: z.array(z.string().max(64)).max(5000).optional() });

export async function DELETE(req: Request, { params }: Ctx) {
  return handle(async () => {
    await requireUser(req);
    const id = await projectId(params);
    const { ids } = zDelete.parse(await readJsonBody(req, 512_000));
    return json({ deleted: await deleteSubmissions(id, ids) });
  });
}

const zConfig = z.object({ webhook: z.string().trim().max(500).nullable() });

export async function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    const me = await requireUser(req);
    if (me?.role === "client") throw new HttpError(403, "Accès réservé à l’équipe");
    const id = await projectId(params);
    const { webhook } = zConfig.parse(await readJsonBody(req, 4096));
    if (webhook && !validWebhook(webhook)) throw new HttpError(400, "Adresse de webhook invalide (http:// ou https://)");
    await writeFormsConfig(id, webhook ? { webhook } : {});
    return json({ webhook: webhook || null });
  });
}
