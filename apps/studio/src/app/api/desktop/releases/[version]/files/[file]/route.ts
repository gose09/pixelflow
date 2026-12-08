import { VERSION_RE, checkFileName, storeReleaseFile } from "@/lib/server/desktop";
import { guard } from "@/lib/server/guard";
import { HttpError, handle, json, requireAdmin } from "@/lib/server/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ version: string; file: string }> };

/** Upload one release file: the raw body is streamed to disk (never buffered). */
export async function PUT(req: Request, { params }: Ctx) {
  const denied = await guard(req);
  if (denied) return denied;
  return handle(async () => {
    await requireAdmin(req);
    const { version, file } = await params;
    if (!VERSION_RE.test(version)) throw new HttpError(400, "Version invalide");
    checkFileName(file);
    if (!req.body) throw new HttpError(400, "Fichier vide");
    return json(await storeReleaseFile(version, file, req.body), { status: 201 });
  });
}
