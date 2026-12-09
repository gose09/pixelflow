/**
 * Public preview links: anyone with `/p/<token>` sees the site live (read-only),
 * without an account. For showing a mock-up to a prospect.
 *
 * - `<data>/settings/public-links.json` (0600). The token is kept so the team can copy
 *   the link again; it only grants viewing, and can be revoked or set to expire.
 * - 24 random bytes per token; lookups compare in constant time.
 */
import { ID_RE } from "@studioflow/core";
import { defaultDataDir } from "@studioflow/storage";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export interface PublicLink {
  token: string;
  projectId: string;
  label?: string;
  createdBy?: string;
  createdAt: string;
  /** null: never expires. */
  expiresAt: string | null;
}

export const LINK_TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;
const file = () => path.join(defaultDataDir(), "settings", "public-links.json");

const alive = (l: PublicLink, now = Date.now()) => l.expiresAt === null || Date.parse(l.expiresAt) > now;

async function load(): Promise<PublicLink[]> {
  try {
    const data = JSON.parse(await readFile(file(), "utf8")) as { links?: PublicLink[] };
    return (data.links ?? []).filter((l) => LINK_TOKEN_RE.test(l.token) && ID_RE.test(l.projectId));
  } catch {
    return [];
  }
}

async function save(links: PublicLink[]) {
  await mkdir(path.dirname(file()), { recursive: true, mode: 0o700 });
  const tmp = `${file()}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, JSON.stringify({ links }, null, 2), { mode: 0o600 });
  await rename(tmp, file());
  await chmod(file(), 0o600).catch(() => {});
}

let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

export async function listLinks(projectId: string): Promise<PublicLink[]> {
  return (await load()).filter((l) => l.projectId === projectId && alive(l));
}

export function createLink(input: { projectId: string; days: number | null; label?: string; createdBy?: string }): Promise<PublicLink> {
  if (!ID_RE.test(input.projectId)) return Promise.reject(new Error("Projet invalide"));
  return exclusive(async () => {
    const now = Date.now();
    const link: PublicLink = {
      token: randomBytes(24).toString("base64url"),
      projectId: input.projectId,
      ...(input.label ? { label: input.label } : {}),
      ...(input.createdBy ? { createdBy: input.createdBy } : {}),
      createdAt: new Date(now).toISOString(),
      expiresAt: input.days ? new Date(now + input.days * 86_400_000).toISOString() : null,
    };
    // Expired links are cleaned up on the way.
    await save([...(await load()).filter((l) => alive(l, now)), link]);
    return link;
  });
}

export function revokeLink(projectId: string, token: string): Promise<boolean> {
  return exclusive(async () => {
    const links = await load();
    const next = links.filter((l) => !(l.projectId === projectId && l.token === token));
    if (next.length === links.length) return false;
    await save(next);
    return true;
  });
}

export function forgetProjectLinks(projectId: string): Promise<void> {
  return exclusive(async () => {
    const links = await load();
    const next = links.filter((l) => l.projectId !== projectId);
    if (next.length !== links.length) await save(next);
  });
}

/** The live link for this token, or null (unknown, revoked or expired). */
export async function resolveLink(token: string): Promise<PublicLink | null> {
  if (!LINK_TOKEN_RE.test(token)) return null;
  const want = Buffer.from(token);
  return (await load()).find((l) => alive(l) && timingSafeEqual(Buffer.from(l.token), want)) ?? null;
}
