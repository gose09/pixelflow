import { NotFoundError } from "@studioflow/storage";
import { handle, json } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";

type Ctx = { params: Promise<{ id: string; versionId: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id, versionId } = await params;
    const v = await repo().getVersion(id, versionId);
    if (!v) throw new NotFoundError("Version introuvable");
    return json(v);
  });
}
