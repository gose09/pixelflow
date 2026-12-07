import { SCHEMA_VERSION, zProject, type Project } from "./schema";
import { checkTreeIntegrity } from "./tree";

export class ProjectValidationError extends Error {
  constructor(message: string, public issues: string[]) {
    super(message);
  }
}

type Migration = (doc: Record<string, unknown>) => Record<string, unknown>;

/** migrations[n] upgrades a document from version n to n + 1. */
const MIGRATIONS: Record<number, Migration> = {};

/**
 * Validate any persisted/imported document, migrating older versions first.
 * Throws ProjectValidationError with readable issues.
 */
export function loadProject(input: unknown): Project {
  if (!input || typeof input !== "object") throw new ProjectValidationError("Not a project document", []);
  let doc = input as Record<string, unknown>;
  let version = typeof doc.schemaVersion === "number" ? doc.schemaVersion : 0;
  if (version > SCHEMA_VERSION) throw new ProjectValidationError(`Document version ${version} is newer than this StudioFlow (${SCHEMA_VERSION})`, []);
  while (version < SCHEMA_VERSION) {
    const m = MIGRATIONS[version];
    if (!m) throw new ProjectValidationError(`No migration from version ${version}`, []);
    doc = { ...m(doc), schemaVersion: version + 1 };
    version++;
  }
  const parsed = zProject.safeParse(doc);
  if (!parsed.success) {
    throw new ProjectValidationError("Invalid project document", parsed.error.issues.slice(0, 20).map((i) => `${i.path.join(".")}: ${i.message}`));
  }
  const project = parsed.data;
  const issues: string[] = [];
  for (const page of project.pages) {
    for (const i of checkTreeIntegrity(page.nodes, page.rootId)) issues.push(`page ${page.name}: ${i.message}${i.nodeId ? ` (${i.nodeId})` : ""}`);
  }
  const homes = project.pages.filter((p) => p.isHome);
  if (homes.length !== 1) issues.push("exactly one home page is required");
  const paths = new Set<string>();
  for (const p of project.pages) {
    if (paths.has(p.path)) issues.push(`duplicate route ${p.path}`);
    paths.add(p.path);
  }
  if (issues.length) throw new ProjectValidationError("Invalid project structure", issues);
  return project;
}
