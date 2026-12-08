import { z } from "zod";
import { VERSION_RE, listReleases, upsertRelease } from "@/lib/server/desktop";
import { guard } from "@/lib/server/guard";
import { handle, json, readJsonBody, requireAdmin, requireUser } from "@/lib/server/http";

// Excluded from the proxy (large uploads live under this path): guard first.

export async function GET(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  return handle(async () => {
    await requireUser(req);
    return json({ releases: await listReleases() });
  });
}

const zRelease = z.object({
  version: z.string().regex(VERSION_RE, "Version attendue : 1.2.3"),
  notes: z.string().max(4000).default(""),
});

/** Create (or update the notes of) a release. Files are sent next, one PUT each. */
export async function POST(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  return handle(async () => {
    await requireAdmin(req);
    const body = zRelease.parse(await readJsonBody(req, 64_000));
    return json(await upsertRelease(body.version, body.notes.trim()), { status: 201 });
  });
}
