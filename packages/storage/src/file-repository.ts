import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ID_RE, loadProject, newId, type Project } from "@studioflow/core";
import { ConflictError, NotFoundError, type ProjectRepository, type ProjectSummary, type VersionSummary } from "./repository";

const FILE_RE = /^[a-z0-9][a-z0-9._-]{0,120}$/;

export function defaultDataDir(): string {
  return process.env.STUDIOFLOW_DATA_DIR ? path.resolve(process.env.STUDIOFLOW_DATA_DIR) : path.join(os.homedir(), ".studioflow", "data");
}

function assertId(id: string): void {
  if (!ID_RE.test(id)) throw new NotFoundError("Invalid id");
}
function assertFile(name: string): void {
  if (!FILE_RE.test(name) || name.includes("..")) throw new NotFoundError("Invalid file name");
}

async function atomicWrite(file: string, data: string | Uint8Array): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, file);
}

async function readJson(file: string): Promise<unknown | null> {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/**
 * Local filesystem adapter. Layout:
 *   <root>/projects/<id>/project.json
 *   <root>/projects/<id>/assets/<fileName>
 *   <root>/projects/<id>/versions/<versionId>.json
 * Every path is derived from validated ids: no user-controlled path segment.
 */
export class FileProjectRepository implements ProjectRepository {
  private locks = new Map<string, Promise<unknown>>();

  constructor(private readonly root: string = defaultDataDir()) {}

  private dir(id: string): string {
    assertId(id);
    return path.join(this.root, "projects", id);
  }

  /** Serialize writes per project within this process. */
  private withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(id) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    this.locks.set(id, next.catch(() => undefined));
    return next;
  }

  async list(): Promise<ProjectSummary[]> {
    let ids: string[];
    try {
      ids = await readdir(path.join(this.root, "projects"));
    } catch {
      return [];
    }
    const out: ProjectSummary[] = [];
    for (const id of ids.filter((i) => ID_RE.test(i))) {
      const raw = (await readJson(path.join(this.dir(id), "project.json"))) as Project | null;
      if (raw?.id === id) out.push({ id, name: raw.name, createdAt: raw.createdAt, updatedAt: raw.updatedAt, pageCount: raw.pages?.length ?? 0, ...(raw.settings?.library ? { library: true } : {}), ...(raw.settings?.template ? { template: true } : {}) });
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<Project | null> {
    const raw = await readJson(path.join(this.dir(id), "project.json"));
    return raw ? loadProject(raw) : null;
  }

  async create(project: Project): Promise<Project> {
    const valid = loadProject(project);
    return this.withLock(valid.id, async () => {
      if (await readJson(path.join(this.dir(valid.id), "project.json"))) throw new ConflictError(valid.updatedAt);
      await atomicWrite(path.join(this.dir(valid.id), "project.json"), JSON.stringify(valid));
      return valid;
    });
  }

  async save(project: Project, opts: { expectedUpdatedAt?: string } = {}): Promise<Project> {
    const valid = loadProject(project);
    return this.withLock(valid.id, async () => {
      const current = (await readJson(path.join(this.dir(valid.id), "project.json"))) as Project | null;
      if (!current) throw new NotFoundError("Projet introuvable");
      if (opts.expectedUpdatedAt && current.updatedAt !== opts.expectedUpdatedAt) throw new ConflictError(current.updatedAt);
      const saved: Project = { ...valid, createdAt: current.createdAt, updatedAt: new Date().toISOString() };
      await atomicWrite(path.join(this.dir(valid.id), "project.json"), JSON.stringify(saved));
      return saved;
    });
  }

  async delete(id: string): Promise<void> {
    await this.withLock(id, () => rm(this.dir(id), { recursive: true, force: true }));
  }

  async putAsset(projectId: string, fileName: string, bytes: Uint8Array): Promise<void> {
    assertFile(fileName);
    await atomicWrite(path.join(this.dir(projectId), "assets", fileName), bytes);
  }

  async readAsset(projectId: string, fileName: string): Promise<Uint8Array | null> {
    assertFile(fileName);
    try {
      return new Uint8Array(await readFile(path.join(this.dir(projectId), "assets", fileName)));
    } catch {
      return null;
    }
  }

  async deleteAsset(projectId: string, fileName: string): Promise<void> {
    assertFile(fileName);
    await rm(path.join(this.dir(projectId), "assets", fileName), { force: true });
  }

  async listVersions(projectId: string): Promise<VersionSummary[]> {
    const index = (await readJson(path.join(this.dir(projectId), "versions", "index.json"))) as VersionSummary[] | null;
    return (index ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createVersion(projectId: string, label: string): Promise<VersionSummary> {
    return this.withLock(projectId, async () => {
      const current = await readJson(path.join(this.dir(projectId), "project.json"));
      if (!current) throw new NotFoundError("Projet introuvable");
      const version: VersionSummary = { id: newId("v_"), label: label.trim().slice(0, 80) || "Version", createdAt: new Date().toISOString() };
      const dir = path.join(this.dir(projectId), "versions");
      await atomicWrite(path.join(dir, `${version.id}.json`), JSON.stringify(current));
      const index = ((await readJson(path.join(dir, "index.json"))) as VersionSummary[] | null) ?? [];
      await atomicWrite(path.join(dir, "index.json"), JSON.stringify([...index, version]));
      return version;
    });
  }

  async getVersion(projectId: string, versionId: string): Promise<Project | null> {
    assertId(versionId);
    const raw = await readJson(path.join(this.dir(projectId), "versions", `${versionId}.json`));
    return raw ? loadProject(raw) : null;
  }
}
