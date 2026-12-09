/**
 * Per-project access for client accounts.
 *
 * - Administrators and editors (global roles) reach every project ("owner").
 * - A client account only reaches the projects shared with it, as `viewer`
 *   (watches the site live, reads form answers) or `editor` (edits the content).
 * - Without accounts (local mode) everybody is owner.
 *
 * Stored in `<data>/settings/access.json` (0600): `{ projects: { <projectId>: { <userId>: role } } }`.
 * Enforced in `guard.ts` for every request of a client account.
 */
import { defaultDataDir } from "@studioflow/storage";
import { ID_RE } from "@studioflow/core";
import { randomBytes } from "node:crypto";
import { chmod, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { PROJECT_ROLES, type ProjectAccess, type ProjectRole } from "../roles";
import type { StoredUser } from "./auth";

interface AccessFile { projects: Record<string, Record<string, ProjectRole>> }

const file = () => path.join(defaultDataDir(), "settings", "access.json");
let cache: { mtime: number; data: AccessFile; file: string } | null = null;

async function load(): Promise<AccessFile> {
  let mtime: number;
  try {
    mtime = (await stat(file())).mtimeMs;
  } catch {
    return { projects: {} };
  }
  if (cache && cache.mtime === mtime && cache.file === file()) return cache.data;
  try {
    const raw = JSON.parse(await readFile(file(), "utf8")) as Partial<AccessFile>;
    const data: AccessFile = { projects: {} };
    for (const [pid, members] of Object.entries(raw.projects ?? {})) {
      if (!ID_RE.test(pid) || !members || typeof members !== "object") continue;
      const clean: Record<string, ProjectRole> = {};
      for (const [uid, role] of Object.entries(members)) if ((PROJECT_ROLES as readonly string[]).includes(role)) clean[uid] = role;
      data.projects[pid] = clean;
    }
    cache = { mtime, data, file: file() };
    return data;
  } catch {
    return { projects: {} };
  }
}

async function save(data: AccessFile) {
  await mkdir(path.dirname(file()), { recursive: true, mode: 0o700 });
  const tmp = `${file()}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  await rename(tmp, file());
  await chmod(file(), 0o600).catch(() => {});
  cache = null;
}

let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

/** What `user` may do with the project (null: nothing, the project does not exist for them). */
export async function projectAccess(user: Pick<StoredUser, "id" | "role"> | null, projectId: string): Promise<ProjectAccess | null> {
  if (!user || user.role !== "client") return "owner";
  return (await load()).projects[projectId]?.[user.id] ?? null;
}

/** Projects shared with a client account, with its role in each. */
export async function sharedProjects(userId: string): Promise<Record<string, ProjectRole>> {
  const out: Record<string, ProjectRole> = {};
  for (const [pid, members] of Object.entries((await load()).projects)) {
    const role = members[userId];
    if (role) out[pid] = role;
  }
  return out;
}

export async function projectMembers(projectId: string): Promise<Record<string, ProjectRole>> {
  return { ...((await load()).projects[projectId] ?? {}) };
}

/** Give (or, with null, take away) a client's access to a project. */
export function setProjectAccess(projectId: string, userId: string, role: ProjectRole | null): Promise<void> {
  if (!ID_RE.test(projectId)) return Promise.reject(new Error("Projet invalide"));
  return exclusive(async () => {
    const data = structuredClone(await load());
    const members = (data.projects[projectId] ??= {});
    if (role) members[userId] = role;
    else delete members[userId];
    if (!Object.keys(members).length) delete data.projects[projectId];
    await save(data);
  });
}

/** Clean-up when a project or an account is deleted. */
export function forgetProject(projectId: string): Promise<void> {
  return exclusive(async () => {
    const data = structuredClone(await load());
    if (!data.projects[projectId]) return;
    delete data.projects[projectId];
    await save(data);
  });
}
export function forgetUser(userId: string): Promise<void> {
  return exclusive(async () => {
    const data = structuredClone(await load());
    let changed = false;
    for (const members of Object.values(data.projects)) if (members[userId]) { delete members[userId]; changed = true; }
    if (changed) await save(data);
  });
}

/* ------------------------------------------------------------ rules */

export type ClientDecision = { allow: true } | { allow: false; status: 403 | 404; redirect?: string };

const ALLOW: ClientDecision = { allow: true };
const deny = (status: 403 | 404 = 403, redirect?: string): ClientDecision => ({ allow: false, status, ...(redirect ? { redirect } : {}) });
const READ = new Set(["GET", "HEAD"]);

/**
 * What a client account may reach. Everything not listed is refused: other
 * people's projects (404, they do not exist for the client), team and account
 * management, shared libraries, the Claude assistant, desktop releases.
 */
export async function clientRule(user: Pick<StoredUser, "id" | "role">, pathname: string, method: string, search: URLSearchParams): Promise<ClientDecision> {
  const read = READ.has(method);
  // Pages.
  if (pathname === "/") return ALLOW;
  let m = /^\/(editor|voir)\/([A-Za-z0-9_-]{1,64})\/?$/.exec(pathname);
  if (m) {
    const access = await projectAccess(user, m[2]!);
    if (!access) return deny(404, "/");
    if (m[1] === "editor" && access === "viewer") return deny(403, `/voir/${m[2]}`);
    return ALLOW;
  }
  if (!pathname.startsWith("/api/")) return deny(403, "/");

  // Own account.
  if (pathname.startsWith("/api/auth/")) {
    if (pathname === "/api/auth/asset-token") return (await projectAccess(user, search.get("projectId") ?? "")) ? ALLOW : deny(404);
    return ALLOW;
  }
  if (pathname === "/api/users" && read) return ALLOW; // filtered to the client itself
  if (pathname === "/api/projects") return read ? ALLOW : deny(); // list filtered by the route

  m = /^\/api\/projects\/([A-Za-z0-9_-]{1,64})(\/.*)?$/.exec(pathname);
  if (!m) return deny();
  const access = await projectAccess(user, m[1]!);
  if (!access) return deny(404);
  const sub = m[2] ?? "";
  if (sub === "/presence") return ALLOW;
  if (sub === "" || sub.startsWith("/assets/") || sub === "/submissions") {
    if (read) return ALLOW;
    if (access !== "editor") return deny();
    // Deleting the project and the webhook stay with the team.
    if (sub === "" && method === "DELETE") return deny();
    if (sub === "/submissions" && method === "PUT") return deny();
    return ALLOW;
  }
  if (access === "editor" && (sub === "/assets" || sub.startsWith("/versions") || sub === "/export")) return ALLOW;
  return deny();
}
