/**
 * Pure document operations. Every editor action, the code parser, the MCP
 * server and (later) the AI assistant mutate documents through these
 * functions only. They mutate their argument in place, which makes them
 * usable both on Immer drafts and on plain cloned objects.
 */
import { newId } from "./ids";
import { createPage } from "./factory";
import type { Animation, Page, Project, SFNode, Style, StyleKey } from "./schema";
import { PATH_RE } from "./schema";
import { acceptsChildren, buildParentMap, collectSubtree, findParentId, getNode, isAncestor } from "./tree";

/** A detached subtree: templates, clipboard, custom components. */
export interface Fragment {
  rootId: string;
  nodes: Record<string, SFNode>;
}

/** Target of a style edit: base (desktop), a breakpoint id, or the hover state. */
export type StyleTarget = { kind: "base" } | { kind: "breakpoint"; id: string } | { kind: "hover" };

export class OperationError extends Error {}

/** Deep clone that also works on Immer drafts (structuredClone rejects Proxies). */
export function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Deep-copy a fragment giving every node a fresh id. */
export function cloneFragment(fragment: Fragment): Fragment {
  const mapping = new Map<string, string>();
  for (const id of Object.keys(fragment.nodes)) mapping.set(id, newId());
  const nodes: Record<string, SFNode> = {};
  for (const [oldId, node] of Object.entries(fragment.nodes)) {
    const id = mapping.get(oldId)!;
    nodes[id] = {
      ...deepClone(node),
      id,
      children: node.children.map((c) => mapping.get(c)!).filter(Boolean),
    };
  }
  return { rootId: mapping.get(fragment.rootId)!, nodes };
}

export function extractFragment(page: Pick<Page, "nodes">, id: string): Fragment {
  const ids = collectSubtree(page.nodes, id);
  const nodes: Record<string, SFNode> = {};
  for (const i of ids) nodes[i] = deepClone(getNode(page, i));
  return { rootId: id, nodes };
}

/** Insert a fragment (cloned with fresh ids) under `parentId` at `index`. Returns the new root id. */
export function insertFragment(page: Page, parentId: string, index: number, fragment: Fragment): string {
  const parent = getNode(page, parentId);
  if (!acceptsChildren(parent)) throw new OperationError(`${parent.type} cannot contain children`);
  const fresh = cloneFragment(fragment);
  Object.assign(page.nodes, fresh.nodes);
  const i = Math.max(0, Math.min(index, parent.children.length));
  parent.children.splice(i, 0, fresh.rootId);
  return fresh.rootId;
}

export function removeNode(page: Page, id: string): void {
  if (id === page.rootId) throw new OperationError("The page root cannot be removed");
  const parentId = findParentId(page.nodes, id);
  if (parentId) {
    const parent = getNode(page, parentId);
    parent.children = parent.children.filter((c) => c !== id);
  }
  for (const i of collectSubtree(page.nodes, id)) delete page.nodes[i];
}

/** Move `id` under `newParentId` at `index` (index in the parent's children *after* removal). */
export function moveNode(page: Page, id: string, newParentId: string, index: number): void {
  if (id === page.rootId) throw new OperationError("The page root cannot be moved");
  if (isAncestor(page.nodes, id, newParentId)) throw new OperationError("Cannot move a node inside itself");
  const target = getNode(page, newParentId);
  if (!acceptsChildren(target)) throw new OperationError(`${target.type} cannot contain children`);
  const oldParentId = findParentId(page.nodes, id);
  if (oldParentId) {
    const oldParent = getNode(page, oldParentId);
    oldParent.children = oldParent.children.filter((c) => c !== id);
  }
  const i = Math.max(0, Math.min(index, target.children.length));
  target.children.splice(i, 0, id);
}

/** Duplicate a node right after itself. Returns the new id. */
export function duplicateNode(page: Page, id: string): string {
  const parentId = findParentId(page.nodes, id);
  if (!parentId) throw new OperationError("The page root cannot be duplicated");
  const parent = getNode(page, parentId);
  const index = parent.children.indexOf(id) + 1;
  return insertFragment(page, parentId, index, extractFragment(page, id));
}

function styleBucket(node: SFNode, target: StyleTarget): Style {
  if (target.kind === "base") return node.style;
  if (target.kind === "hover") return node.hover;
  return (node.responsive[target.id] ??= {});
}

/** Set (or clear with `undefined`/"") a style value. */
export function setStyle(page: Page, id: string, target: StyleTarget, key: StyleKey, value: string | undefined): void {
  const node = getNode(page, id);
  const bucket = styleBucket(node, target);
  if (value === undefined || value === "") delete bucket[key];
  else bucket[key] = value;
  if (target.kind === "breakpoint" && Object.keys(bucket).length === 0) delete node.responsive[target.id];
}

export function setProp(page: Page, id: string, key: string, value: string | undefined): void {
  const node = getNode(page, id);
  if (value === undefined) delete node.props[key];
  else node.props[key] = value;
}

export function setAnimation(page: Page, id: string, animation: Animation | undefined): void {
  const node = getNode(page, id);
  if (animation) node.animation = animation;
  else delete node.animation;
}

export function renameNode(page: Page, id: string, name: string): void {
  const node = getNode(page, id);
  const trimmed = name.trim().slice(0, 80);
  if (trimmed) node.name = trimmed;
  else delete node.name;
}

export function setEditorFlag(page: Page, id: string, flag: "hidden" | "locked", value: boolean): void {
  const node = getNode(page, id);
  if (value) node.editor[flag] = true;
  else delete node.editor[flag];
}

export function setTag(page: Page, id: string, tag: string): void {
  getNode(page, id).tag = tag;
}

/** Siblings ordering helper used by keyboard shortcuts / layers panel. */
export function indexInParent(page: Page, id: string): { parentId: string; index: number } | null {
  const parents = buildParentMap(page.nodes);
  const parentId = parents.get(id);
  if (!parentId) return null;
  return { parentId, index: getNode(page, parentId).children.indexOf(id) };
}

// ---------------------------------------------------------------- pages

export function normalizePath(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split("/")
    .map((s) => s.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""))
    .filter(Boolean)
    .join("/");
  return "/" + cleaned;
}

function uniquePath(project: Project, wanted: string, exceptPageId?: string): string {
  const taken = new Set(project.pages.filter((p) => p.id !== exceptPageId).map((p) => p.path));
  if (!taken.has(wanted)) return wanted;
  for (let i = 2; ; i++) {
    const candidate = wanted === "/" ? `/page-${i}` : `${wanted}-${i}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export function addPage(project: Project, name: string, path?: string): Page {
  const p = createPage(name.trim() || "Untitled", uniquePath(project, normalizePath(path ?? name)));
  if (p.path === "/") p.path = uniquePath(project, "/page");
  project.pages.push(p);
  return p;
}

export function removePage(project: Project, pageId: string): void {
  if (project.pages.length <= 1) throw new OperationError("A project needs at least one page");
  const page = project.pages.find((p) => p.id === pageId);
  if (!page) throw new OperationError("Page not found");
  project.pages = project.pages.filter((p) => p.id !== pageId);
  if (page.isHome) setHomePage(project, project.pages[0]!.id);
}

export function duplicatePage(project: Project, pageId: string): Page {
  const src = project.pages.find((p) => p.id === pageId);
  if (!src) throw new OperationError("Page not found");
  const frag = cloneFragment({ rootId: src.rootId, nodes: src.nodes });
  const copy: Page = {
    ...deepClone(src),
    id: newId("pg_"),
    name: `${src.name} copy`,
    path: uniquePath(project, src.path === "/" ? "/home-copy" : `${src.path}-copy`),
    isHome: false,
    rootId: frag.rootId,
    nodes: frag.nodes,
  };
  project.pages.splice(project.pages.indexOf(src) + 1, 0, copy);
  return copy;
}

export function renamePage(project: Project, pageId: string, name: string): void {
  const page = project.pages.find((p) => p.id === pageId);
  if (!page) throw new OperationError("Page not found");
  page.name = name.trim().slice(0, 80) || page.name;
}

export function setPagePath(project: Project, pageId: string, path: string): void {
  const page = project.pages.find((p) => p.id === pageId);
  if (!page) throw new OperationError("Page not found");
  if (page.isHome) throw new OperationError("The home page route is always /");
  const normalized = normalizePath(path);
  if (normalized === "/" || !PATH_RE.test(normalized)) throw new OperationError("Invalid route");
  if (project.pages.some((p) => p.id !== pageId && p.path === normalized))
    throw new OperationError(`Route ${normalized} is already used`);
  page.path = normalized;
}

/** The home page always owns "/". The previous home gets a route derived from its name. */
export function setHomePage(project: Project, pageId: string): void {
  const target = project.pages.find((p) => p.id === pageId);
  if (!target) throw new OperationError("Page not found");
  for (const p of project.pages) {
    if (p.isHome && p.id !== pageId) {
      p.isHome = false;
      p.path = uniquePath(project, normalizePath(p.name) === "/" ? "/page" : normalizePath(p.name), p.id);
    }
  }
  target.isHome = true;
  target.path = "/";
}
