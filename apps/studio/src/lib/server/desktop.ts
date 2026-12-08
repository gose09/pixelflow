import "server-only";
import { defaultDataDir } from "@studioflow/storage";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { HttpError } from "./http";

/**
 * Releases of the desktop app, stored flat in `<data>/desktop/updates/`: the
 * layout electron-updater's "generic" provider reads (latest*.yml + installers).
 * `releases.json` indexes them for the downloads page.
 */
export const VERSION_RE = /^\d{1,4}\.\d{1,4}\.\d{1,6}(-[0-9A-Za-z.-]{1,30})?$/;
/** Plain file names only: no separators, no leading dot. */
export const FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,180}$/;
const EXTENSIONS = [".exe", ".msi", ".dmg", ".zip", ".AppImage", ".deb", ".rpm", ".blockmap", ".yml", ".tar.gz"];
export const MAX_RELEASE_FILE = 1024 * 1024 * 1024;

export type Platform = "windows" | "mac" | "linux" | "update";

export interface ReleaseFile { name: string; size: number; platform: Platform }
export interface Release { version: string; notes: string; createdAt: string; files: ReleaseFile[] }

const dir = () => path.join(defaultDataDir(), "desktop", "updates");
const indexFile = () => path.join(defaultDataDir(), "desktop", "releases.json");

export function platformOf(name: string): Platform {
  if (name.endsWith(".yml") || name.endsWith(".blockmap")) return "update";
  if (/\.(exe|msi)$/i.test(name)) return "windows";
  if (/\.dmg$/i.test(name) || /mac.*\.zip$/i.test(name)) return "mac";
  return "linux";
}

export function checkFileName(name: string): void {
  if (!FILE_RE.test(name) || name.includes("..") || !EXTENSIONS.some((e) => name.endsWith(e))) {
    throw new HttpError(400, `Nom de fichier refusé : ${name.slice(0, 80)} (attendu : un fichier généré par electron-builder)`);
  }
  if (name.endsWith(".yml") && !/^latest(-mac|-linux|-linux-arm64)?\.yml$/.test(name)) {
    throw new HttpError(400, "Seuls latest.yml, latest-mac.yml et latest-linux.yml sont acceptés");
  }
}

export function filePath(name: string): string {
  checkFileName(name);
  return path.join(dir(), name);
}

export async function listReleases(): Promise<Release[]> {
  try {
    const data = JSON.parse(await readFile(indexFile(), "utf8")) as { releases?: Release[] };
    return (data.releases ?? []).sort((a, b) => compareVersions(b.version, a.version));
  } catch {
    return [];
  }
}

async function saveReleases(releases: Release[]): Promise<void> {
  await mkdir(path.dirname(indexFile()), { recursive: true });
  const tmp = `${indexFile()}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify({ releases }, null, 2));
  await rename(tmp, indexFile());
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/);
  const pb = b.split(/[.-]/);
  for (let i = 0; i < 3; i++) {
    const d = Number(pa[i] ?? 0) - Number(pb[i] ?? 0);
    if (d) return d;
  }
  // A pre-release sorts before the release itself.
  const ra = a.includes("-");
  const rb = b.includes("-");
  return ra === rb ? a.localeCompare(b) : ra ? -1 : 1;
}

/** Serialize index updates (uploads arrive in parallel). */
let queue: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

export function upsertRelease(version: string, notes: string): Promise<Release> {
  return locked(async () => {
    const releases = await listReleases();
    let r = releases.find((x) => x.version === version);
    if (!r) {
      r = { version, notes, createdAt: new Date().toISOString(), files: [] };
      releases.push(r);
    } else r.notes = notes;
    await saveReleases(releases);
    return r;
  });
}

/** Stream a request body to the updates folder, then index it under `version`. */
export async function storeReleaseFile(version: string, name: string, body: ReadableStream<Uint8Array>): Promise<ReleaseFile> {
  const target = filePath(name);
  await mkdir(dir(), { recursive: true });
  const tmp = `${target}.${process.pid}.${Date.now()}.part`;
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      size += chunk.length;
      if (size > MAX_RELEASE_FILE) cb(new HttpError(413, "Fichier trop lourd (1 Go max)"));
      else cb(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(body as import("node:stream/web").ReadableStream<Uint8Array>), limit, createWriteStream(tmp, { mode: 0o644 }));
    if (name.endsWith(".yml")) checkYml(await readFile(tmp, "utf8"), version);
    await rename(tmp, target);
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
  const file: ReleaseFile = { name, size, platform: platformOf(name) };
  await locked(async () => {
    const releases = await listReleases();
    let r = releases.find((x) => x.version === version);
    if (!r) {
      r = { version, notes: "", createdAt: new Date().toISOString(), files: [] };
      releases.push(r);
    }
    // A file name belongs to a single release.
    for (const other of releases) other.files = other.files.filter((f) => f.name !== name);
    r.files.push(file);
    r.files.sort((a, b) => a.name.localeCompare(b.name));
    await saveReleases(releases);
  });
  return file;
}

function checkYml(text: string, version: string): void {
  const m = /^version:\s*['"]?([^'"\s]+)/m.exec(text);
  if (!m) throw new HttpError(400, "Fichier latest*.yml invalide (pas de version)");
  if (m[1] !== version) throw new HttpError(400, `Ce fichier latest*.yml décrit la version ${m[1]}, pas ${version}`);
}

export function deleteRelease(version: string): Promise<void> {
  return locked(async () => {
    const releases = await listReleases();
    const r = releases.find((x) => x.version === version);
    if (!r) throw new HttpError(404, "Version introuvable");
    for (const f of r.files) await rm(path.join(dir(), f.name), { force: true });
    await saveReleases(releases.filter((x) => x !== r));
  });
}

export async function fileInfo(name: string): Promise<{ path: string; size: number } | null> {
  try {
    const p = filePath(name);
    const s = await stat(p);
    return s.isFile() ? { path: p, size: s.size } : null;
  } catch {
    return null;
  }
}
