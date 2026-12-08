import { newId, type Asset } from "@studioflow/core";
import { NotFoundError, UploadError, validateUpload } from "@studioflow/storage";
import { guard } from "@/lib/server/guard";
import { handle, json } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Stores the file and returns its Asset record. The client adds the record to
 * the document (single writer of the document = the editor).
 */
export async function POST(req: Request, { params }: Ctx) {
  const denied = await guard(req);
  if (denied) return denied;
  return handle(async () => {
    const { id } = await params;
    const project = await repo().get(id);
    if (!project) throw new NotFoundError("Projet introuvable");
    const form = await req.formData();
    const file = form.get("file");
    const folder = String(form.get("folder") ?? "").replace(/[^\w -]/g, "").slice(0, 120);
    if (!(file instanceof File)) throw new UploadError("Fichier manquant");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const v = validateUpload(file.name, file.type, bytes);
    const taken = new Set(project.assets.map((a) => a.fileName));
    let fileName = `${v.safeBaseName}.${v.ext}`;
    while (taken.has(fileName)) fileName = `${v.safeBaseName}-${newId().slice(0, 4).toLowerCase()}.${v.ext}`;
    await repo().putAsset(id, fileName, bytes);
    const asset: Asset = {
      id: newId("as_"), name: file.name.slice(0, 120), folder, fileName, mime: v.mime, size: bytes.byteLength, kind: v.kind,
      createdAt: new Date().toISOString(),
    };
    return json(asset, { status: 201 });
  });
}
