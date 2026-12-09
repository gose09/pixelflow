import type { Project } from "@studioflow/core";

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  createdAt: string;
  pageCount: number;
  /** Shared as a library (settings.library). */
  library?: boolean;
  /** Offered as a starting point for new projects (settings.template). */
  template?: boolean;
}

export interface VersionSummary {
  id: string;
  label: string;
  createdAt: string;
}

export class ConflictError extends Error {
  constructor(public currentUpdatedAt: string) {
    super("The project was modified elsewhere");
  }
}
export class NotFoundError extends Error {}

/**
 * Persistence boundary. The V1 adapter stores files locally; a Postgres
 * (Drizzle) adapter will implement the same interface (see docs/ROADMAP.md).
 */
export interface ProjectRepository {
  list(): Promise<ProjectSummary[]>;
  get(id: string): Promise<Project | null>;
  create(project: Project): Promise<Project>;
  /** Optimistic concurrency: rejects with ConflictError when `expectedUpdatedAt` is stale. */
  save(project: Project, opts?: { expectedUpdatedAt?: string }): Promise<Project>;
  delete(id: string): Promise<void>;

  putAsset(projectId: string, fileName: string, bytes: Uint8Array): Promise<void>;
  readAsset(projectId: string, fileName: string): Promise<Uint8Array | null>;
  deleteAsset(projectId: string, fileName: string): Promise<void>;

  listVersions(projectId: string): Promise<VersionSummary[]>;
  createVersion(projectId: string, label: string): Promise<VersionSummary>;
  getVersion(projectId: string, versionId: string): Promise<Project | null>;
}
