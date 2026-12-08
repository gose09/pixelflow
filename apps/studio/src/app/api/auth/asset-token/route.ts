import { ID_RE } from "@studioflow/core";
import { authEnabled, createAssetToken } from "@/lib/server/auth";
import { HttpError, handle, json, requireUser } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Token for the sandboxed preview, which cannot send the session cookie. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireUser(req);
    const projectId = new URL(req.url).searchParams.get("projectId") ?? "";
    if (!ID_RE.test(projectId)) throw new HttpError(400, "Projet invalide");
    return json({ token: (await authEnabled()) ? await createAssetToken(projectId) : null });
  });
}
