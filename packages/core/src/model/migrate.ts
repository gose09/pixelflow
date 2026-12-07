import { ANIMATION_PRESETS, SCHEMA_VERSION, zProject, type Project } from "./schema";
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
  if (!input || typeof input !== "object") throw new ProjectValidationError("Ce n'est pas un document de projet", []);
  let doc = input as Record<string, unknown>;
  let version = typeof doc.schemaVersion === "number" ? doc.schemaVersion : 0;
  if (version > SCHEMA_VERSION) throw new ProjectValidationError(`La version ${version} du document est plus récente que ce StudioFlow (${SCHEMA_VERSION})`, []);
  while (version < SCHEMA_VERSION) {
    const m = MIGRATIONS[version];
    if (!m) throw new ProjectValidationError(`Aucune migration depuis la version ${version}`, []);
    doc = { ...m(doc), schemaVersion: version + 1 };
    version++;
  }
  const parsed = zProject.safeParse(doc);
  if (!parsed.success) {
    throw new ProjectValidationError("Document de projet invalide", parsed.error.issues.slice(0, 20).map((i) => `${i.path.join(".")}: ${i.message}`));
  }
  const project = parsed.data;
  const issues: string[] = [];
  for (const page of project.pages) {
    for (const i of checkTreeIntegrity(page.nodes, page.rootId)) issues.push(`page ${page.name}: ${i.message}${i.nodeId ? ` (${i.nodeId})` : ""}`);
  }
  const homes = project.pages.filter((p) => p.isHome);
  if (homes.length !== 1) issues.push("exactement une page d'accueil est requise");
  const paths = new Set<string>();
  for (const p of project.pages) {
    if (paths.has(p.path)) issues.push(`route en double ${p.path}`);
    paths.add(p.path);
  }
  const names = new Set<string>();
  for (const a of project.animations) {
    if (names.has(a.name) || (ANIMATION_PRESETS as readonly string[]).includes(a.name)) issues.push(`nom d'animation en double ${a.name}`);
    names.add(a.name);
  }
  if (issues.length) throw new ProjectValidationError("Structure de projet invalide", issues);
  return project;
}
