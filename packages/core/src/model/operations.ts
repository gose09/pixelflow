/**
 * Pure document operations. Every editor action, the code parser, the MCP
 * server and (later) the AI assistant mutate documents through these
 * functions only. They mutate their argument in place, which makes them
 * usable both on Immer drafts and on plain cloned objects.
 */
import { newId } from "./ids";
import { createPage } from "./factory";
import type { Animation, AnimationDef, Keyframe, Page, Project, SFNode, Style, StyleKey } from "./schema";
import { animationNameFrom, defaultAnimationDef } from "./animations";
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
  dedupeElementIds(page, fresh);
  Object.assign(page.nodes, fresh.nodes);
  const i = Math.max(0, Math.min(index, parent.children.length));
  parent.children.splice(i, 0, fresh.rootId);
  return fresh.rootId;
}

/**
 * HTML ids must stay unique in a page: ids of the fragment already used in the page
 * get a suffix, and the fragment's own references (click targets, label `for`) follow.
 */
function dedupeElementIds(page: Page, fragment: Fragment): void {
  const taken = new Set(Object.values(page.nodes).map((n) => n.props.elementId).filter(Boolean));
  const renamed = new Map<string, string>();
  for (const n of Object.values(fragment.nodes)) {
    const id = n.props.elementId;
    if (!id || !taken.has(id)) continue;
    let next = id;
    for (let i = 2; taken.has(next); i++) next = `${id}-${i}`;
    taken.add(next);
    renamed.set(id, next);
    n.props.elementId = next;
  }
  if (!renamed.size) return;
  for (const n of Object.values(fragment.nodes)) {
    for (const key of ["clickTarget", "htmlFor"] as const) {
      const v = n.props[key];
      if (v && renamed.has(v)) n.props[key] = renamed.get(v)!;
    }
  }
}

export function removeNode(page: Page, id: string): void {
  if (id === page.rootId) throw new OperationError("La racine de la page ne peut pas être supprimée");
  const parentId = findParentId(page.nodes, id);
  if (parentId) {
    const parent = getNode(page, parentId);
    parent.children = parent.children.filter((c) => c !== id);
  }
  for (const i of collectSubtree(page.nodes, id)) delete page.nodes[i];
}

/** Move `id` under `newParentId` at `index` (index in the parent's children *after* removal). */
export function moveNode(page: Page, id: string, newParentId: string, index: number): void {
  if (id === page.rootId) throw new OperationError("La racine de la page ne peut pas être déplacée");
  if (isAncestor(page.nodes, id, newParentId)) throw new OperationError("Impossible de déplacer un élément dans lui-même");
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
  if (!parentId) throw new OperationError("La racine de la page ne peut pas être dupliquée");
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
  const p = createPage(name.trim() || "Sans titre", uniquePath(project, normalizePath(path ?? name)));
  if (p.path === "/") p.path = uniquePath(project, "/page");
  project.pages.push(p);
  return p;
}

export function removePage(project: Project, pageId: string): void {
  if (project.pages.length <= 1) throw new OperationError("A project needs at least one page");
  const page = project.pages.find((p) => p.id === pageId);
  if (!page) throw new OperationError("Page introuvable");
  project.pages = project.pages.filter((p) => p.id !== pageId);
  if (page.isHome) setHomePage(project, project.pages[0]!.id);
}

export function duplicatePage(project: Project, pageId: string): Page {
  const src = project.pages.find((p) => p.id === pageId);
  if (!src) throw new OperationError("Page introuvable");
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
  if (!page) throw new OperationError("Page introuvable");
  page.name = name.trim().slice(0, 80) || page.name;
}

export function setPagePath(project: Project, pageId: string, path: string): void {
  const page = project.pages.find((p) => p.id === pageId);
  if (!page) throw new OperationError("Page introuvable");
  if (page.isHome) throw new OperationError("La route de la page d'accueil est toujours /");
  const normalized = normalizePath(path);
  if (normalized === "/" || !PATH_RE.test(normalized)) throw new OperationError("Route invalide");
  if (project.pages.some((p) => p.id !== pageId && p.path === normalized))
    throw new OperationError(`Route ${normalized} is already used`);
  page.path = normalized;
}

/** The home page always owns "/". The previous home gets a route derived from its name. */
export function setHomePage(project: Project, pageId: string): void {
  const target = project.pages.find((p) => p.id === pageId);
  if (!target) throw new OperationError("Page introuvable");
  for (const p of project.pages) {
    if (p.isHome && p.id !== pageId) {
      p.isHome = false;
      p.path = uniquePath(project, normalizePath(p.name) === "/" ? "/page" : normalizePath(p.name), p.id);
    }
  }
  target.isHome = true;
  target.path = "/";
}

// ---------------------------------------------------------------- animations

function animationDef(project: Project, id: string): AnimationDef {
  const def = project.animations.find((a) => a.id === id);
  if (!def) throw new OperationError(`Animation inconnue ${id}`);
  return def;
}

/** Every node of every page (and saved component) that uses an animation name. */
function forEachAnimatedNode(project: Project, name: string, fn: (node: SFNode) => void): void {
  for (const page of project.pages) for (const n of Object.values(page.nodes)) if (n.animation?.preset === name) fn(n);
  for (const c of project.components) for (const n of Object.values(c.nodes)) if (n.animation?.preset === name) fn(n);
}

export function addAnimationDef(project: Project, label: string, keyframes?: Keyframe[]): AnimationDef {
  const name = animationNameFrom(label, project.animations.map((a) => a.name));
  const def = defaultAnimationDef(newId("anim_"), name, label.trim().slice(0, 60) || name);
  if (keyframes) def.keyframes = deepClone(keyframes);
  project.animations.push(def);
  return def;
}

export function duplicateAnimationDef(project: Project, id: string): AnimationDef {
  const src = animationDef(project, id);
  return addAnimationDef(project, `${src.label} (copie)`, src.keyframes);
}

/** Rename an animation: its CSS name follows and every reference is updated. */
export function renameAnimationDef(project: Project, id: string, label: string): void {
  const def = animationDef(project, id);
  const trimmed = label.trim().slice(0, 60);
  if (!trimmed) return;
  const name = animationNameFrom(trimmed, project.animations.filter((a) => a.id !== id).map((a) => a.name));
  forEachAnimatedNode(project, def.name, (n) => { n.animation!.preset = name; });
  def.label = trimmed;
  def.name = name;
}

/** Delete an animation; elements that used it lose their animation. Returns how many were affected. */
export function removeAnimationDef(project: Project, id: string): number {
  const def = animationDef(project, id);
  let count = 0;
  forEachAnimatedNode(project, def.name, (n) => { delete n.animation; count++; });
  project.animations = project.animations.filter((a) => a.id !== id);
  return count;
}

export function setKeyframes(project: Project, id: string, keyframes: Keyframe[]): void {
  if (keyframes.length < 2) throw new OperationError("Une animation a au moins deux étapes");
  animationDef(project, id).keyframes = deepClone(keyframes).sort((a, b) => a.offset - b.offset);
}

/**
 * Apply an element's animation to its children with an increasing delay
 * (Webflow-like stagger). Returns the number of animated children.
 */
export function staggerChildren(page: Page, id: string, step: number): number {
  const node = getNode(page, id);
  if (!node.animation) throw new OperationError("L'élément n'a pas d'animation");
  const base = node.animation;
  node.children.forEach((childId, i) => {
    const child = getNode(page, childId);
    child.animation = { ...base, delay: Math.min(20000, base.delay + i * Math.max(0, step)) };
  });
  delete node.animation;
  return node.children.length;
}
