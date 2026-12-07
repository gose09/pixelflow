import { loadProject } from "../model/migrate";
import { SCHEMA_VERSION, type Project } from "../model/schema";

/** Envelope of the documented JSON export (docs/JSON_FORMAT.md). */
export interface ProjectJsonExport {
  $schema: string;
  format: "studioflow.project";
  formatVersion: number;
  generator: string;
  exportedAt: string;
  project: Project;
}

export function exportProjectJson(project: Project, generator = "StudioFlow 0.1.0"): ProjectJsonExport {
  return {
    $schema: "https://studioflow.dev/schema/project-v1.json",
    format: "studioflow.project",
    formatVersion: SCHEMA_VERSION,
    generator,
    exportedAt: new Date().toISOString(),
    project,
  };
}

/** Import a JSON export (or a bare project document). Validates and migrates. */
export function importProjectJson(input: unknown): Project {
  const doc = input as Partial<ProjectJsonExport> | null;
  if (doc && doc.format === "studioflow.project") return loadProject(doc.project);
  return loadProject(input);
}
