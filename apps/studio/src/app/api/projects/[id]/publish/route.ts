import { ID_RE, exportProject } from "@studioflow/core";
import { z } from "zod";
import { HttpError, handle, json, readJsonBody, requireUser } from "@/lib/server/http";
import { PublishError, loadPublish, publicConfig, publishSftp, saveSftpConfig, testSftp } from "@/lib/server/publish";
import { repo } from "@/lib/server/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Publishing is the team's job: client accounts never reach this route (guard + check here). */
async function team(req: Request, params: Ctx["params"]) {
  const me = await requireUser(req);
  if (me?.role === "client") throw new HttpError(403, "Accès réservé à l’équipe");
  const { id } = await params;
  if (!ID_RE.test(id)) throw new HttpError(404, "Projet introuvable");
  const project = await repo().get(id);
  if (!project) throw new HttpError(404, "Projet introuvable");
  return { me, id, project };
}

const failed = (e: unknown) => {
  if (!(e instanceof PublishError)) throw e;
  return json({ error: e.message, code: e.code, ...(e.fingerprint ? { fingerprint: e.fingerprint } : {}) }, { status: e.code === "busy" ? 409 : 400 });
};

export async function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await team(req, params);
    const data = await loadPublish(id);
    return json({ sftp: publicConfig(data.sftp), last: data.last ?? null });
  });
}

const secret = z.string().max(20_000).optional();
const zConfig = z.object({
  host: z.string().trim().min(1).max(253),
  port: z.number().int().min(1).max(65535).default(22),
  username: z.string().trim().min(1).max(100),
  remoteDir: z.string().max(300).default("www"),
  siteUrl: z.string().trim().max(300).regex(/^https?:\/\/[^\s]+$/, "Adresse du site : http(s)://…").optional().or(z.literal("")),
  password: z.string().max(500).optional(),
  privateKey: secret,
  passphrase: z.string().max(500).optional(),
});

export async function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await team(req, params);
    const body = zConfig.parse(await readJsonBody(req, 64_000));
    try {
      const saved = await saveSftpConfig(id, { ...body, siteUrl: body.siteUrl || undefined });
      return json({ sftp: publicConfig(saved) });
    } catch (e) {
      return failed(e);
    }
  });
}

const zAction = z.object({ action: z.enum(["test", "publish"]), trust: z.boolean().optional() });

export async function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { me, id, project } = await team(req, params);
    const { action, trust } = zAction.parse(await readJsonBody(req, 4096));
    try {
      if (action === "test") return json(await testSftp(id, trust));
      const { files, warnings } = await exportProject(project, "html-css", { readAsset: (f) => repo().readAsset(id, f) });
      const result = await publishSftp(id, files, me?.name ?? "Local");
      return json({ result, warnings });
    } catch (e) {
      return failed(e);
    }
  });
}
