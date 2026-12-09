/**
 * Publishing a project's site (HTML + CSS export) to the client's web hosting over SFTP
 * (OVH, o2switch, a VPS…).
 *
 * - Settings per project in `<data>/publish/<projectId>.json` (0600). Password and private
 *   key never leave the server: the browser only learns whether one is set.
 * - The server's host key is pinned on the first successful test (trust on first use);
 *   a later change is refused until someone looks at it and accepts the new key.
 * - A manifest (`.studioflow.json`) in the remote folder lists what StudioFlow wrote:
 *   the next publication only deletes files from that list, never the client's own files.
 */
import { createHash, randomBytes } from "node:crypto";
import { chmod, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { ID_RE } from "@studioflow/core";
import { defaultDataDir } from "@studioflow/storage";

export interface SftpConfig {
  host: string;
  port: number;
  username: string;
  password?: string;
  privateKey?: string;
  passphrase?: string;
  /** Folder of the site on the server, e.g. `www` or `/home/me/public_html`. */
  remoteDir: string;
  /** Public address of the site, for the "open the site" link. */
  siteUrl?: string;
  /** SHA-256 of the server's host key (hex), pinned on the first test. */
  hostKey?: string;
}
export interface PublishResult { at: string; by: string; ok: boolean; uploaded: number; removed: number; error?: string }
interface Stored { sftp?: SftpConfig; last?: PublishResult }

export type PublicSftpConfig = Omit<SftpConfig, "password" | "privateKey" | "passphrase"> & { hasPassword: boolean; hasKey: boolean };

export const MANIFEST = ".studioflow.json";
/** Files of the HTML export that are not part of the site. */
const NOT_PUBLISHED = /^(README\.md|design\/)/;
const HOST_RE = /^(?=.{1,253}$)[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*$|^\[?[0-9a-fA-F:.]+\]?$/;

export class PublishError extends Error {
  constructor(message: string, public code: "config" | "hostkey-unknown" | "hostkey-changed" | "connect" | "busy" = "config", public fingerprint?: string) {
    super(message);
  }
}

const file = (projectId: string) => {
  if (!ID_RE.test(projectId)) throw new PublishError("Projet invalide");
  return path.join(defaultDataDir(), "publish", `${projectId}.json`);
};

export async function loadPublish(projectId: string): Promise<Stored> {
  try {
    return JSON.parse(await readFile(file(projectId), "utf8")) as Stored;
  } catch {
    return {};
  }
}

async function savePublish(projectId: string, data: Stored) {
  const f = file(projectId);
  await mkdir(path.dirname(f), { recursive: true, mode: 0o700 });
  const tmp = `${f}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  await rename(tmp, f);
  await chmod(f, 0o600).catch(() => {});
}

export async function deleteProjectPublish(projectId: string) {
  await rm(file(projectId), { force: true });
}

export function publicConfig(c: SftpConfig | undefined): PublicSftpConfig | null {
  if (!c) return null;
  const { password, privateKey, passphrase: _p, ...rest } = c;
  return { ...rest, hasPassword: !!password, hasKey: !!privateKey };
}

/** Remote folder: relative to the login folder or absolute, without `..`. */
export function cleanRemoteDir(dir: string): string {
  const d = dir.trim().replace(/\\/g, "/").replace(/\/+$/, "") || ".";
  if (d.length > 300 || d.includes("\0") || d.split("/").includes("..")) throw new PublishError("Dossier distant invalide");
  return d;
}

export interface ConfigInput {
  host: string; port: number; username: string; remoteDir: string; siteUrl?: string;
  /** New secrets; omitted (undefined) keeps the stored ones. Empty string removes them. */
  password?: string; privateKey?: string; passphrase?: string;
}

/** Save the SFTP settings; a new host forgets the pinned host key. */
export async function saveSftpConfig(projectId: string, input: ConfigInput): Promise<SftpConfig> {
  if (!HOST_RE.test(input.host)) throw new PublishError("Nom de serveur invalide");
  const data = await loadPublish(projectId);
  const prev = data.sftp;
  const next: SftpConfig = {
    host: input.host.trim(),
    port: input.port,
    username: input.username.trim(),
    remoteDir: cleanRemoteDir(input.remoteDir),
    ...(input.siteUrl ? { siteUrl: input.siteUrl } : {}),
  };
  const keep = (k: "password" | "privateKey" | "passphrase") => (input[k] === undefined ? prev?.[k] : input[k] || undefined);
  for (const k of ["password", "privateKey", "passphrase"] as const) {
    const v = keep(k);
    if (v) next[k] = v;
  }
  if (!next.password && !next.privateKey) throw new PublishError("Indiquez un mot de passe ou une clé privée");
  if (prev?.hostKey && prev.host === next.host && prev.port === next.port) next.hostKey = prev.hostKey;
  await savePublish(projectId, { ...data, sftp: next });
  return next;
}

/* ------------------------------------------------------------ remote files */

/** The few remote operations publishing needs (an SFTP session, or a fake in tests). */
export interface RemoteFs {
  mkdir(dir: string): Promise<void>;
  put(file: string, data: Buffer): Promise<void>;
  remove(file: string): Promise<void>;
  /** File content, or null when it does not exist. */
  read(file: string): Promise<Buffer | null>;
}

export function siteFiles(files: Record<string, string | Uint8Array>): Record<string, Buffer> {
  const out: Record<string, Buffer> = {};
  for (const [name, content] of Object.entries(files)) {
    if (NOT_PUBLISHED.test(name)) continue;
    if (name.split("/").some((s) => s === ".." || s === "") || name.startsWith("/")) throw new PublishError(`Fichier d'export invalide : ${name}`);
    out[name] = typeof content === "string" ? Buffer.from(content, "utf8") : Buffer.from(content);
  }
  return out;
}

/**
 * Upload the site, then remove what the previous publication wrote and is gone now.
 * The manifest is written last, so an interrupted publication is simply redone.
 */
export async function syncSite(fs: RemoteFs, remoteDir: string, files: Record<string, Buffer>): Promise<{ uploaded: number; removed: number }> {
  const join = (f: string) => path.posix.join(remoteDir, f);
  let previous: string[] = [];
  try {
    const raw = await fs.read(join(MANIFEST));
    const parsed = raw ? (JSON.parse(raw.toString("utf8")) as { files?: unknown }) : null;
    if (Array.isArray(parsed?.files)) previous = parsed.files.filter((f): f is string => typeof f === "string" && !f.split("/").includes("..") && !f.startsWith("/"));
  } catch { /* no or unreadable manifest: nothing to remove */ }

  const names = Object.keys(files).sort();
  const dirs = new Set<string>([remoteDir]);
  for (const n of names) {
    const d = path.posix.dirname(n);
    if (d !== ".") dirs.add(join(d));
  }
  for (const d of [...dirs].sort((a, b) => a.length - b.length)) await fs.mkdir(d);
  for (const n of names) await fs.put(join(n), files[n]!);
  let removed = 0;
  for (const old of previous) {
    if (Object.hasOwn(files, old) || old === MANIFEST) continue;
    try {
      await fs.remove(join(old));
      removed++;
    } catch { /* already gone */ }
  }
  await fs.put(join(MANIFEST), Buffer.from(JSON.stringify({ generator: "StudioFlow", publishedAt: new Date().toISOString(), files: names }, null, 2)));
  return { uploaded: names.length, removed };
}

/* ------------------------------------------------------------ SFTP */

const fingerprintOf = (key: Buffer) => createHash("sha256").update(key).digest("base64").replace(/=+$/, "");

/**
 * Open an SFTP session. `expected` pins the host key: a different key is refused.
 * Without it, any key is accepted and returned (first test).
 */
async function connect(c: SftpConfig, expected: string | undefined) {
  const { default: SftpClient } = await import("ssh2-sftp-client");
  const client = new SftpClient("studioflow");
  let seen: string | undefined;
  try {
    await client.connect({
      host: c.host.replace(/^\[|\]$/g, ""),
      port: c.port,
      username: c.username,
      ...(c.privateKey ? { privateKey: c.privateKey, ...(c.passphrase ? { passphrase: c.passphrase } : {}) } : {}),
      ...(c.password ? { password: c.password } : {}),
      readyTimeout: 15_000,
      retries: 0,
      hostVerifier: (key: Buffer) => {
        seen = fingerprintOf(key);
        return !expected || seen === expected;
      },
    } as Parameters<typeof client.connect>[0]);
  } catch (e) {
    await client.end().catch(() => {});
    if (expected && seen && seen !== expected) {
      throw new PublishError("L’empreinte du serveur a changé depuis le dernier test. Vérifiez auprès de l’hébergeur avant de l’accepter.", "hostkey-changed", `SHA256:${seen}`);
    }
    const msg = e instanceof Error ? e.message : String(e);
    if (/authentication/i.test(msg)) throw new PublishError("Identifiant, mot de passe ou clé refusés par le serveur.", "connect");
    if (/ENOTFOUND|EAI_AGAIN/.test(msg)) throw new PublishError(`Serveur introuvable : ${c.host}`, "connect");
    if (/ECONNREFUSED/.test(msg)) throw new PublishError(`Connexion refusée par ${c.host}:${c.port} (le SFTP est-il activé ?)`, "connect");
    if (/timed out|ETIMEDOUT/i.test(msg)) throw new PublishError(`Pas de réponse de ${c.host}:${c.port}`, "connect");
    throw new PublishError(`Connexion impossible : ${msg.replace(/^connect: /, "")}`, "connect");
  }
  const fs: RemoteFs = {
    async mkdir(dir) {
      if (!(await client.exists(dir))) await client.mkdir(dir, true);
    },
    async put(f, data) {
      await client.put(data, f);
    },
    async remove(f) {
      await client.delete(f);
    },
    async read(f) {
      if ((await client.exists(f)) !== "-") return null;
      return (await client.get(f)) as Buffer;
    },
  };
  return { fs, fingerprint: seen, end: () => client.end().catch(() => {}) };
}

/**
 * Check the settings. The first time (or with `trust` after a change), the server's
 * host key is pinned.
 */
export async function testSftp(projectId: string, trust = false): Promise<{ fingerprint: string; pinned: boolean; dirExists: boolean }> {
  const data = await loadPublish(projectId);
  const c = data.sftp;
  if (!c) throw new PublishError("Configurez d’abord la connexion SFTP");
  const session = await connect(c, trust ? undefined : c.hostKey);
  try {
    const dirExists = (await session.fs.read(path.posix.join(c.remoteDir, MANIFEST))) !== null || (await dirPresent(session.fs, c.remoteDir));
    const pinned = !c.hostKey || trust;
    if (pinned) await savePublish(projectId, { ...data, sftp: { ...c, hostKey: session.fingerprint } });
    return { fingerprint: `SHA256:${session.fingerprint}`, pinned, dirExists };
  } finally {
    await session.end();
  }
}

async function dirPresent(fs: RemoteFs, dir: string): Promise<boolean> {
  try {
    await fs.mkdir(dir);
    return true;
  } catch {
    return false;
  }
}

const running = new Set<string>();

/** Upload the site. `files` is the HTML + CSS export of the project. */
export async function publishSftp(projectId: string, files: Record<string, string | Uint8Array>, by: string): Promise<PublishResult> {
  const data = await loadPublish(projectId);
  const c = data.sftp;
  if (!c) throw new PublishError("Configurez d’abord la connexion SFTP");
  if (!c.hostKey) throw new PublishError("Testez d’abord la connexion : l’empreinte du serveur doit être enregistrée.", "hostkey-unknown");
  if (running.has(projectId)) throw new PublishError("Une publication est déjà en cours", "busy");
  running.add(projectId);
  const at = new Date().toISOString();
  let result: PublishResult;
  try {
    const site = siteFiles(files);
    const session = await connect(c, c.hostKey);
    try {
      const { uploaded, removed } = await syncSite(session.fs, c.remoteDir, site);
      result = { at, by, ok: true, uploaded, removed };
    } finally {
      await session.end();
    }
  } catch (e) {
    result = { at, by, ok: false, uploaded: 0, removed: 0, error: e instanceof Error ? e.message : String(e) };
    await savePublish(projectId, { ...(await loadPublish(projectId)), last: result });
    running.delete(projectId);
    throw e instanceof PublishError ? e : new PublishError(result.error!, "connect");
  }
  await savePublish(projectId, { ...(await loadPublish(projectId)), last: result });
  running.delete(projectId);
  return result;
}
