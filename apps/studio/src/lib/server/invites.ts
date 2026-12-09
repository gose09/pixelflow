/**
 * Invitation links: an administrator creates a single-use link; the invited
 * person picks their own name, username and password. Only a SHA-256 hash of
 * the token is stored (`<data>/settings/invites.json`, 0600): the link is shown
 * once, at creation.
 */
import { defaultDataDir } from "@studioflow/storage";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ProjectRole } from "../roles";
import type { Role } from "./auth";

export interface StoredInvite {
  id: string;
  tokenHash: string;
  role: Role;
  /** Suggested name, pre-filled on the invitation page. */
  name?: string;
  /** Client invitations: the project shared with the new account. */
  project?: { id: string; access: ProjectRole };
  createdBy: string;
  createdAt: string;
  expiresAt: string;
}
export type PublicInvite = Omit<StoredInvite, "tokenHash">;

export const INVITE_ID_RE = /^inv_[a-f0-9]{12}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;
const file = () => path.join(defaultDataDir(), "settings", "invites.json");
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export const publicInvite = ({ tokenHash: _, ...rest }: StoredInvite): PublicInvite => rest;

async function load(): Promise<StoredInvite[]> {
  try {
    const data = JSON.parse(await readFile(file(), "utf8")) as { invites?: StoredInvite[] };
    const now = Date.now();
    return (data.invites ?? []).filter((i) => Date.parse(i.expiresAt) > now);
  } catch {
    return [];
  }
}

async function save(invites: StoredInvite[]) {
  await mkdir(path.dirname(file()), { recursive: true, mode: 0o700 });
  const tmp = `${file()}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, JSON.stringify({ invites }, null, 2), { mode: 0o600 });
  await rename(tmp, file());
  await chmod(file(), 0o600).catch(() => {});
}

/** Serialises read-modify-write cycles (single-use tokens must not be used twice). */
let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

export const listInvites = async () => (await load()).map(publicInvite);

export function createInvite(input: { role: Role; name?: string; project?: StoredInvite["project"]; days: number; createdBy: string }): Promise<{ invite: PublicInvite; token: string }> {
  return exclusive(async () => {
    const token = randomBytes(24).toString("base64url");
    const now = Date.now();
    const invite: StoredInvite = {
      id: `inv_${randomBytes(6).toString("hex")}`,
      tokenHash: hash(token),
      role: input.role,
      ...(input.name ? { name: input.name } : {}),
      ...(input.project && input.role === "client" ? { project: input.project } : {}),
      createdBy: input.createdBy,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + input.days * 86_400_000).toISOString(),
    };
    await save([...(await load()), invite]);
    return { invite: publicInvite(invite), token };
  });
}

export function deleteInvite(id: string): Promise<boolean> {
  return exclusive(async () => {
    const invites = await load();
    const next = invites.filter((i) => i.id !== id);
    if (next.length === invites.length) return false;
    await save(next);
    return true;
  });
}

function match(invites: StoredInvite[], token: string): StoredInvite | null {
  if (!TOKEN_RE.test(token)) return null;
  const h = Buffer.from(hash(token));
  return invites.find((i) => timingSafeEqual(Buffer.from(i.tokenHash), h)) ?? null;
}

export async function findInvite(token: string): Promise<PublicInvite | null> {
  const found = match(await load(), token);
  return found && publicInvite(found);
}

/** Runs `use` with the invite, then deletes it, atomically. Null when the token is invalid or expired. */
export function consumeInvite<T>(token: string, use: (invite: PublicInvite) => Promise<T>): Promise<T | null> {
  return exclusive(async () => {
    const invites = await load();
    const found = match(invites, token);
    if (!found) return null;
    const result = await use(publicInvite(found));
    await save(invites.filter((i) => i.id !== found.id));
    return result;
  });
}
