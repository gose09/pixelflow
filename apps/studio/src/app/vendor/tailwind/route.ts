import { readFile } from "node:fs/promises";
import path from "node:path";

/** Serves the Tailwind v4 browser compiler locally for the sandboxed preview (no CDN). */
let cached: string | null = null;

export async function GET() {
  if (!cached) {
    // Resolved from the app directory (bundlers rewrite require.resolve).
    cached = await readFile(path.join(process.cwd(), "node_modules", "@tailwindcss", "browser", "dist", "index.global.js"), "utf8");
  }
  return new Response(cached, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
}
