import { VERSION_RE, deleteRelease } from "@/lib/server/desktop";
import { guard } from "@/lib/server/guard";
import { HttpError, handle, json, requireAdmin } from "@/lib/server/http";

type Ctx = { params: Promise<{ version: string }> };

export async function DELETE(req: Request, { params }: Ctx) {
  const denied = await guard(req);
  if (denied) return denied;
  return handle(async () => {
    await requireAdmin(req);
    const { version } = await params;
    if (!VERSION_RE.test(version)) throw new HttpError(400, "Version invalide");
    await deleteRelease(version);
    return json({ ok: true });
  });
}
