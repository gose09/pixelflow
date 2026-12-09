import { BUILTIN_ASSETS } from "@studioflow/core";
import { FORMATS } from "@studioflow/storage";
import { guard } from "@/lib/server/guard";
import { handle } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";

type Ctx = { params: Promise<{ id: string; file: string }> };

function mimeFor(file: string): string {
  const ext = file.split(".").pop()?.toLowerCase() ?? "";
  return FORMATS.find((f) => f.ext.includes(ext))?.mime[0] ?? "application/octet-stream";
}

const SAFE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  // Even a valid SVG is served inert: no script, no external loads.
  "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
  "Cache-Control": "private, max-age=60",
};

export async function GET(req: Request, { params }: Ctx) {
  const denied = await guard(req);
  if (denied) return denied;
  return handle(async () => {
    const { id, file } = await params;
    const builtin = BUILTIN_ASSETS[file];
    if (builtin) return new Response(builtin.content, { headers: { ...SAFE_HEADERS, "Content-Type": builtin.mime } });
    const bytes = await repo().readAsset(id, file);
    if (!bytes) return new Response("Not found", { status: 404 });
    // 3D models are read with fetch() by the sandboxed preview (opaque origin): CORS, never credentials.
    const cors: Record<string, string> = file.toLowerCase().endsWith(".glb") ? { "Access-Control-Allow-Origin": "*" } : {};
    return new Response(bytes as unknown as BodyInit, { headers: { ...SAFE_HEADERS, ...cors, "Content-Type": mimeFor(file) } });
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const denied = await guard(req);
  if (denied) return denied;
  return handle(async () => {
    const { id, file } = await params;
    await repo().deleteAsset(id, file);
    return new Response(null, { status: 204 });
  });
}
