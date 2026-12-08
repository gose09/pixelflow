/**
 * Shared libraries (« bibliothèques ») between projects.
 *
 * A project flagged `settings.library` shares its linked components. Using one
 * in another project copies it there (master tree + variants) with
 * `source = { projectId, componentId, hash }`; its instances then behave like
 * any linked component. When the library changes, its hash changes: the
 * project offers an update, which replaces the local master and rebuilds every
 * instance (content of each copy is kept, local edits of the shared part are
 * replaced by the library's version).
 */
import { assetFileName, ASSET_URL_PREFIX } from "./assets";
import { refreshInstances } from "./components";
import { newId } from "./ids";
import { deepClone } from "./operations";
import { ANIMATION_PRESETS, type AnimationDef, type CustomComponent, type Project, type Tokens } from "./schema";

/** Stable short hash (cyrb53) of a string. */
function hashString(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Content hash of a library component: changes whenever what a copy receives changes. */
export function componentHash(c: CustomComponent): string {
  return hashString(JSON.stringify({ name: c.name, category: c.category, rootId: c.rootId, nodes: c.nodes, variants: c.variants }));
}

/** Asset file names referenced by a component (images, video posters). */
export function componentAssetFiles(c: CustomComponent): string[] {
  const files = new Set<string>();
  for (const n of Object.values(c.nodes)) {
    for (const key of ["src", "poster"]) {
      const f = assetFileName(n.props[key]);
      if (f) files.add(f);
    }
  }
  return [...files].sort();
}

/** Point the asset references of a component to renamed files. */
export function renameComponentAssets(c: CustomComponent, renames: Map<string, string>): void {
  if (!renames.size) return;
  for (const n of Object.values(c.nodes)) {
    for (const key of ["src", "poster"]) {
      const f = assetFileName(n.props[key]);
      const to = f && renames.get(f);
      if (to) n.props[key] = `${ASSET_URL_PREFIX}${to}`;
    }
  }
}

/** Colors, fonts and custom animations a component relies on. */
export function componentDependencies(library: Project, c: CustomComponent): { tokens: Tokens; animations: AnimationDef[] } {
  const text = JSON.stringify(c.nodes);
  const tokens: Tokens = { colors: {}, fonts: {} };
  for (const [k, v] of Object.entries(library.tokens.colors)) if (text.includes(`"${k}"`)) tokens.colors[k] = v;
  for (const [k, v] of Object.entries(library.tokens.fonts)) if (text.includes(`"${k}"`)) tokens.fonts[k] = v;
  const used = new Set(Object.values(c.nodes).map((n) => n.animation?.preset).filter(Boolean) as string[]);
  const animations = library.animations.filter((a) => used.has(a.name) && !(ANIMATION_PRESETS as readonly string[]).includes(a.name));
  return { tokens, animations };
}

export interface LibraryImport {
  libraryId: string;
  /** Components as sent by the library (asset references already adapted), with `source` set. */
  components: CustomComponent[];
  tokens: Tokens;
  animations: AnimationDef[];
}

/**
 * Add or update library components in `project`. Existing tokens and
 * animations of the project are never overwritten. Returns the local id of
 * each library component (library component id → local id).
 */
export function applyLibraryImport(project: Project, data: LibraryImport): Map<string, string> {
  const ids = new Map<string, string>();
  for (const [k, v] of Object.entries(data.tokens.colors)) project.tokens.colors[k] ??= v;
  for (const [k, v] of Object.entries(data.tokens.fonts)) project.tokens.fonts[k] ??= v;
  const names = new Set(project.animations.map((a) => a.name));
  for (const a of data.animations) if (!names.has(a.name) && project.animations.length < 200) project.animations.push(deepClone(a));

  for (const incoming of data.components) {
    const source = incoming.source ?? { projectId: data.libraryId, componentId: incoming.id, hash: componentHash(incoming) };
    const existing = project.components.find((c) => c.source?.projectId === source.projectId && c.source.componentId === source.componentId);
    if (existing) {
      existing.name = incoming.name;
      existing.category = incoming.category;
      existing.rootId = incoming.rootId;
      existing.nodes = deepClone(incoming.nodes);
      existing.variants = deepClone(incoming.variants);
      existing.source = { ...source };
      refreshInstances(project, existing.id);
      ids.set(source.componentId, existing.id);
    } else {
      const id = newId("cmp_");
      project.components.push({ ...deepClone(incoming), id, createdAt: new Date().toISOString(), source: { ...source } });
      ids.set(source.componentId, id);
    }
  }
  return ids;
}

/** Library components of `project` whose library version differs (component id → new hash). */
export function outdatedLibraryComponents(project: Project, hashes: Map<string, string>): CustomComponent[] {
  return project.components.filter((c) => {
    if (!c.source) return false;
    const h = hashes.get(`${c.source.projectId}:${c.source.componentId}`);
    return h !== undefined && h !== c.source.hash;
  });
}

