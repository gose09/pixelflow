import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { fileInfo } from "@/lib/server/desktop";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ file: string }> };

/**
 * Public update feed of the desktop app (electron-updater "generic" provider)
 * and download links of the downloads page. Holds only the app installers.
 */
export async function GET(_req: Request, { params }: Ctx) {
  const { file } = await params;
  const info = await fileInfo(file);
  if (!info) return new Response("Introuvable", { status: 404 });
  const yml = file.endsWith(".yml");
  const headers: Record<string, string> = {
    "Content-Type": yml ? "text/yaml; charset=utf-8" : "application/octet-stream",
    "Content-Length": String(info.size),
    "Cache-Control": yml ? "no-cache" : "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  if (!yml && !file.endsWith(".blockmap")) headers["Content-Disposition"] = `attachment; filename="${file}"`;
  const stream = Readable.toWeb(createReadStream(info.path)) as ReadableStream<Uint8Array>;
  return new Response(stream, { headers });
}
