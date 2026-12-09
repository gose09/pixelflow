import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Serves three.js locally for the sandboxed preview's 3D scenes (no CDN).
 * Only the ES module build and its addons are reachable: the requested path is
 * checked against a strict pattern before it is read.
 */
const ALLOWED = /^(build\/three\.(module|core)\.js|examples\/jsm\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*\.js)$/;
const cache = new Map<string, string>();

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const rel = (await params).path.join("/");
  if (!ALLOWED.test(rel)) return new Response("Introuvable", { status: 404 });
  let code = cache.get(rel);
  if (code === undefined) {
    try {
      code = await readFile(path.join(process.cwd(), "node_modules", "three", ...rel.split("/")), "utf8");
    } catch {
      return new Response("Introuvable", { status: 404 });
    }
    cache.set(rel, code);
  }
  return new Response(code, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
      // Module scripts from the preview's opaque origin need CORS.
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
}
