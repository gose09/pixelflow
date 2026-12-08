import { json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Liveness probe for Docker / reverse proxies. */
export function GET() {
  return json({ ok: true, version: process.env.STUDIOFLOW_VERSION ?? "dev" });
}
