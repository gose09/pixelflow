/**
 * Accounts and sessions.
 *
 * - Users live in `<data>/settings/users.json` (0600), passwords hashed with scrypt.
 * - Sessions are stateless signed cookies (HMAC-SHA256 with a per-install secret);
 *   changing a password or deleting a user invalidates its sessions (`sessionVersion`).
 * - Authentication is on as soon as one account exists, and always when the
 *   server accepts remote hosts (homelab). With remote access and no account yet,
 *   creating the first admin requires the setup code printed in the server logs.
 *
 * Imported by `proxy.ts` (Node.js runtime) and by API routes.
 */
import { defaultDataDir } from "@studioflow/storage";
import { createHmac, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { chmod, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;

export const SESSION_COOKIE = "sf_session";
export const SESSION_DAYS = 30;
export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{1,31}$/;
export const ROLES = ["admin", "editor"] as const;
export type Role = (typeof ROLES)[number];

export interface StoredUser {
  id: string;
  username: string;
  name: string;
  role: Role;
  color: string;
  passwordHash: string;
  sessionVersion: number;
  createdAt: string;
}
export type PublicUser = Pick<StoredUser, "id" | "username" | "name" | "role" | "color">;

const COLORS = ["#2563eb", "#9333ea", "#db2777", "#ea580c", "#16a34a", "#0891b2", "#ca8a04", "#dc2626", "#4f46e5", "#0d9488"];

const settingsDir = () => path.join(defaultDataDir(), "settings");
const usersFile = () => path.join(settingsDir(), "users.json");

export const remoteAllowed = () => process.env.STUDIOFLOW_ALLOW_REMOTE === "1";

export function publicUser(u: StoredUser): PublicUser {
  return { id: u.id, username: u.username, name: u.name, role: u.role, color: u.color };
}

async function writePrivate(file: string, data: string) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, data, { mode: 0o600 });
  await rename(tmp, file);
  await chmod(file, 0o600).catch(() => {});
}

/* ------------------------------------------------------------------ users */

let cache: { mtime: number; users: StoredUser[] } | null = null;

export async function loadUsers(): Promise<StoredUser[]> {
  let mtime: number;
  try {
    mtime = (await stat(usersFile())).mtimeMs;
  } catch {
    cache = { mtime: -1, users: [] };
    return [];
  }
  if (cache && cache.mtime === mtime) return cache.users;
  const data = JSON.parse(await readFile(usersFile(), "utf8")) as { users?: StoredUser[] };
  cache = { mtime, users: Array.isArray(data.users) ? data.users : [] };
  return cache.users;
}

export async function saveUsers(users: StoredUser[]): Promise<void> {
  await writePrivate(usersFile(), JSON.stringify({ users }, null, 2));
  cache = null;
}

export async function authEnabled(): Promise<boolean> {
  return remoteAllowed() || (await loadUsers()).length > 0;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const N = 16384, r = 8, p = 1;
  const hash = await scrypt(password.normalize("NFKC"), salt, 64, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const got = await scrypt(password.normalize("NFKC"), Buffer.from(salt, "base64"), expected.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
  });
  return got.length === expected.length && timingSafeEqual(got, expected);
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return "Le mot de passe doit faire au moins 8 caractères";
  if (password.length > 200) return "Mot de passe trop long";
  return null;
}

export async function createUser(input: { username: string; name: string; password: string; role: Role }): Promise<StoredUser> {
  const users = await loadUsers();
  const username = input.username.trim().toLowerCase();
  if (!USERNAME_RE.test(username)) throw new AuthError("Identifiant : 2 à 32 caractères (lettres minuscules, chiffres, . _ -)");
  if (users.some((u) => u.username === username)) throw new AuthError("Cet identifiant existe déjà");
  const pwError = validatePassword(input.password);
  if (pwError) throw new AuthError(pwError);
  const user: StoredUser = {
    id: `usr_${randomBytes(6).toString("hex")}`,
    username,
    name: input.name.trim().slice(0, 60) || username,
    role: input.role,
    color: COLORS[users.length % COLORS.length]!,
    passwordHash: await hashPassword(input.password),
    sessionVersion: 1,
    createdAt: new Date().toISOString(),
  };
  await saveUsers([...users, user]);
  return user;
}

export class AuthError extends Error {}

/* --------------------------------------------------------------- sessions */

let secretCache: Buffer | null = null;

async function sessionSecret(): Promise<Buffer> {
  if (process.env.STUDIOFLOW_SESSION_SECRET) return Buffer.from(process.env.STUDIOFLOW_SESSION_SECRET);
  if (secretCache) return secretCache;
  const file = path.join(settingsDir(), "session-secret");
  try {
    const s = (await readFile(file, "utf8")).trim();
    if (s.length >= 32) return (secretCache = Buffer.from(s));
  } catch {
    /* created below */
  }
  const s = randomBytes(32).toString("hex");
  await writePrivate(file, s);
  return (secretCache = Buffer.from(s));
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

async function sign(payload: string): Promise<string> {
  return createHmac("sha256", await sessionSecret()).update(payload).digest("base64url");
}

async function verifySigned(token: string): Promise<Record<string, unknown> | null> {
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = Buffer.from(await sign(body));
  const got = Buffer.from(mac);
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function createSessionToken(user: StoredUser): Promise<string> {
  const body = b64url(JSON.stringify({ u: user.id, v: user.sessionVersion, e: Date.now() + SESSION_DAYS * 86_400_000 }));
  return `${body}.${await sign(body)}`;
}

export async function userFromToken(token: string | undefined | null): Promise<StoredUser | null> {
  if (!token || token.length > 1000) return null;
  const data = await verifySigned(token);
  if (!data || typeof data.e !== "number" || data.e < Date.now()) return null;
  const user = (await loadUsers()).find((u) => u.id === data.u);
  return user && user.sessionVersion === data.v ? user : null;
}

/** Short-lived signed token that lets the sandboxed preview load a project's assets. */
export async function createAssetToken(projectId: string): Promise<string> {
  const body = b64url(JSON.stringify({ a: projectId, e: Date.now() + 12 * 3_600_000 }));
  return `${body}.${await sign(body)}`;
}

export async function assetTokenAllows(token: string | null, projectId: string): Promise<boolean> {
  if (!token || token.length > 500) return false;
  const data = await verifySigned(token);
  return !!data && data.a === projectId && typeof data.e === "number" && data.e > Date.now();
}

export function cookieFromHeader(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k !== SESSION_COOKIE) continue;
    try {
      return decodeURIComponent(v.join("="));
    } catch {
      return null;
    }
  }
  return null;
}

export async function userFromRequest(req: Request): Promise<StoredUser | null> {
  return userFromToken(cookieFromHeader(req.headers.get("cookie")));
}

export function isHttps(req: Request): boolean {
  return req.headers.get("x-forwarded-proto") === "https" || new URL(req.url).protocol === "https:";
}

export function sessionCookie(token: string, req: Request): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${isHttps(req) ? "; Secure" : ""}`;
}

export function clearSessionCookie(req: Request): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps(req) ? "; Secure" : ""}`;
}

/* ------------------------------------------------------------ setup code */

let setupCodeCache: string | null = null;

/** One-time code required to create the first admin over the network. Printed in the logs. */
export async function setupCode(): Promise<string> {
  if (setupCodeCache) return setupCodeCache;
  const file = path.join(settingsDir(), "setup-code");
  let code: string;
  try {
    code = (await readFile(file, "utf8")).trim();
  } catch {
    code = Array.from({ length: 3 }, () => String(randomInt(0, 1000)).padStart(3, "0")).join("-");
    await writePrivate(file, code);
  }
  console.warn(`\n[StudioFlow] Aucun compte. Code d'installation pour créer l'administrateur : ${code}\n`);
  return (setupCodeCache = code);
}

export function setupCodeRequired(): boolean {
  return remoteAllowed();
}

/* ----------------------------------------------------------- rate limits */

const failures = new Map<string, { count: number; until: number }>();

export function clientKey(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

/** Seconds to wait before another attempt, or 0. */
export function loginBlocked(key: string): number {
  const f = failures.get(key);
  return f && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0;
}

export function recordLogin(key: string, ok: boolean) {
  if (ok) return void failures.delete(key);
  const f = failures.get(key) ?? { count: 0, until: 0 };
  f.count++;
  // 5 free attempts, then 30 s, 60 s, 120 s… (max 15 min)
  if (f.count >= 5) f.until = Date.now() + Math.min(15 * 60_000, 30_000 * 2 ** (f.count - 5));
  failures.set(key, f);
  if (failures.size > 10_000) failures.clear();
}
