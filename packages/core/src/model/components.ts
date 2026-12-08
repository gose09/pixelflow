/**
 * Linked components (« composants réutilisables »).
 *
 * A project component owns a master tree (`component.nodes`). Each use of it in
 * a page is an *instance*: a regular subtree whose root carries
 * `instance: { componentId, variantId? }` and whose nodes carry
 * `editor.master` = id of the matching master node. Codegen, canvas, preview and
 * export therefore keep working on plain nodes.
 *
 * Rules (simple to explain to a user):
 * - structure, styles, classes and animations are shared: editing them in any
 *   instance updates the component, then every other instance;
 * - content (`props`: texts, links, images…) belongs to each instance;
 * - a variant stores style overrides on top of the master; while an instance
 *   shows a variant, its style edits go to that variant.
 *
 * `reconcileComponents` enforces these rules after every change. It only
 * writes when something is out of sync, so it is cheap on Immer drafts.
 */
import { elementTag } from "../codegen/elements";
import { newId } from "./ids";
import { deepClone, OperationError, type Fragment } from "./operations";
import type { ComponentVariant, CustomComponent, Page, Project, SFNode, Style } from "./schema";
import { acceptsChildren, collectSubtree, getNode } from "./tree";

/* ----------------------------------------------------------------- helpers */

export function findComponent(project: Pick<Project, "components">, id: string): CustomComponent | undefined {
  return project.components.find((c) => c.id === id);
}

/** Id of the instance root containing `id` (itself included), if any. */
export function instanceRootOf(nodes: Record<string, SFNode>, id: string): string | undefined {
  const parents = new Map<string, string>();
  for (const n of Object.values(nodes)) for (const c of n.children) parents.set(c, n.id);
  let cur: string | undefined = id;
  while (cur) {
    if (nodes[cur]?.instance) return cur;
    cur = parents.get(cur);
  }
  return undefined;
}

/** Every instance root of a page, in tree order. */
export function pageInstances(page: Pick<Page, "nodes" | "rootId">): string[] {
  return collectSubtree(page.nodes, page.rootId).filter((id) => page.nodes[id]?.instance);
}

/** Number of instances of a component across the project. */
export function countInstances(project: Project, componentId: string): number {
  let n = 0;
  for (const p of project.pages) for (const id of pageInstances(p)) if (p.nodes[id]!.instance!.componentId === componentId) n++;
  return n;
}

function variantOf(component: CustomComponent, variantId?: string): ComponentVariant | undefined {
  return variantId ? component.variants.find((v) => v.id === variantId) : undefined;
}

/** Shared part of a node (everything but ids, content and per-instance editor flags). */
function shape(n: SFNode) {
  return {
    type: n.type,
    // Rendered tag: an implicit tag ("div") equals its explicit form after a code round-trip.
    tag: elementTag(n),
    name: n.name ?? null,
    style: sortKeys(n.style),
    responsive: Object.fromEntries(Object.keys(n.responsive).sort().map((k) => [k, sortKeys(n.responsive[k]!)])),
    hover: sortKeys(n.hover),
    animation: n.animation ?? null,
    extraClasses: n.extraClasses,
  };
}

function sortKeys(s: Style): Style {
  return Object.fromEntries(Object.entries(s).sort(([a], [b]) => (a < b ? -1 : 1))) as Style;
}

/** Canonical description of an instance subtree, used to detect edits. */
function signature(nodes: Record<string, SFNode>, id: string): unknown {
  const n = nodes[id];
  if (!n) return null;
  return { m: n.editor.master ?? null, ...shape(n), c: n.children.map((c) => signature(nodes, c)) };
}

/** The shape every instance of (component, variant) must have. */
function expectedSignature(component: CustomComponent, variantId?: string): unknown {
  const variant = variantOf(component, variantId);
  const walk = (id: string): unknown => {
    const m = component.nodes[id];
    if (!m) return null;
    const patch = variant?.styles[id];
    const n: SFNode = patch ? { ...m, style: { ...m.style, ...patch.style }, hover: { ...m.hover, ...patch.hover } } : m;
    return { m: id, ...shape(n), c: m.children.map(walk) };
  };
  return walk(component.rootId);
}

/* ---------------------------------------------------------- materializing */

/**
 * Rebuild instance `rootId` of `page` from its component. Node ids, content
 * (props) and editor flags of existing nodes are kept (matched by master id).
 */
function materialize(page: Page, rootId: string, component: CustomComponent): void {
  const root = getNode(page, rootId);
  const inst = root.instance!;
  const variant = variantOf(component, inst.variantId);
  const oldIds = collectSubtree(page.nodes, rootId);
  const byMaster = new Map<string, SFNode>();
  for (const id of oldIds) {
    const n = page.nodes[id]!;
    if (n.editor.master && !byMaster.has(n.editor.master)) byMaster.set(n.editor.master, n);
  }
  const keep = new Set<string>();
  const build = (mid: string, isRoot: boolean): string => {
    const m = component.nodes[mid]!;
    const prev = isRoot ? root : byMaster.get(mid);
    const reuse = prev && prev.type === m.type && !keep.has(prev.id) ? prev : undefined;
    const id = isRoot ? rootId : reuse?.id ?? newId();
    keep.add(id);
    const patch = variant?.styles[mid];
    const children = m.children.filter((c) => component.nodes[c]).map((c) => build(c, false));
    const next: SFNode = {
      id,
      type: m.type,
      ...(m.tag ? { tag: m.tag } : {}),
      ...(m.name ? { name: m.name } : {}),
      props: deepClone(reuse && reuse.type === m.type ? reuse.props : m.props),
      style: { ...deepClone(m.style), ...(patch ? deepClone(patch.style) : {}) },
      responsive: deepClone(m.responsive),
      hover: { ...deepClone(m.hover), ...(patch ? deepClone(patch.hover) : {}) },
      ...(m.animation ? { animation: deepClone(m.animation) } : {}),
      extraClasses: [...m.extraClasses],
      children,
      ...(isRoot ? { instance: { ...inst } } : {}),
      editor: {
        ...(reuse?.editor.hidden ? { hidden: true } : {}),
        ...(reuse?.editor.locked ? { locked: true } : {}),
        master: mid,
      },
    };
    page.nodes[id] = next;
    return id;
  };
  build(component.rootId, true);
  for (const id of oldIds) if (!keep.has(id)) delete page.nodes[id];
}

/** Write the shared part of an edited instance back into its component. */
function pushToMaster(page: Page, rootId: string, component: CustomComponent): void {
  const inst = page.nodes[rootId]!.instance!;
  const variant = variantOf(component, inst.variantId);
  const old = component.nodes;
  const nodes: Record<string, SFNode> = {};
  const patches: ComponentVariant["styles"] = {};
  const used = new Set<string>();
  const walk = (id: string): string => {
    const n = page.nodes[id]!;
    let mid = n.editor.master;
    // Unknown, reused (duplicated node) or retyped master ids become new master nodes.
    if (!mid || used.has(mid) || (old[mid] && old[mid]!.type !== n.type)) mid = newId();
    used.add(mid);
    n.editor.master = mid;
    const prev = old[mid];
    const children = n.children.filter((c) => page.nodes[c]).map(walk);
    let style = deepClone(n.style);
    let hover = deepClone(n.hover);
    if (variant && prev) {
      // Variant edit: the base keeps its styles, the variant stores what differs.
      const diff = (cur: Style, base: Style): Style =>
        Object.fromEntries(Object.entries(cur).filter(([k, v]) => base[k as keyof Style] !== v)) as Style;
      const ps = diff(style, prev.style);
      const ph = diff(hover, prev.hover);
      if (Object.keys(ps).length || Object.keys(ph).length) patches[mid] = { style: ps, hover: ph };
      style = deepClone(prev.style);
      hover = deepClone(prev.hover);
    }
    nodes[mid] = {
      id: mid,
      type: n.type,
      ...(n.tag ? { tag: n.tag } : {}),
      ...(n.name ? { name: n.name } : {}),
      props: deepClone(prev ? prev.props : n.props),
      style,
      responsive: deepClone(n.responsive),
      hover,
      ...(n.animation ? { animation: deepClone(n.animation) } : {}),
      extraClasses: [...n.extraClasses],
      children,
      editor: {},
    };
    return mid;
  };
  component.rootId = walk(rootId);
  component.nodes = nodes;
  for (const v of component.variants) {
    if (v === variant) v.styles = patches;
    else for (const k of Object.keys(v.styles)) if (!nodes[k]) delete v.styles[k];
  }
}

/* -------------------------------------------------------------- reconcile */

/**
 * Bring every instance in line with its component. When an instance was
 * edited (its shared part no longer matches), that edit becomes the
 * component's new state and is propagated to all the other instances.
 * Instances on `preferPageId` win ties (the page being edited).
 * Returns true when anything changed.
 */
export function reconcileComponents(project: Project, preferPageId?: string): boolean {
  let changed = false;
  const pages = [...project.pages].sort((a, b) => Number(b.id === preferPageId) - Number(a.id === preferPageId));

  // 1. Clean links: unknown components, nested instances, stray master ids.
  for (const page of pages) {
    const walk = (id: string, inside: boolean) => {
      const n = page.nodes[id];
      if (!n) return;
      if (n.instance && (inside || !findComponent(project, n.instance.componentId))) {
        delete n.instance;
        changed = true;
      }
      if (n.instance) {
        const c = findComponent(project, n.instance.componentId)!;
        if (n.instance.variantId && !variantOf(c, n.instance.variantId)) {
          delete n.instance.variantId;
          changed = true;
        }
      }
      const within = inside || !!n.instance;
      if (!within && n.editor.master) {
        delete n.editor.master;
        changed = true;
      }
      n.children.forEach((c) => walk(c, within));
    };
    walk(page.rootId, false);
  }

  // 2. Per component: find an edited instance, push it, re-materialize the others.
  for (const component of project.components) {
    const instances: Array<{ page: Page; rootId: string }> = [];
    for (const page of pages) for (const id of pageInstances(page)) if (page.nodes[id]!.instance!.componentId === component.id) instances.push({ page, rootId: id });
    if (!instances.length) continue;
    const expected = new Map<string, string>();
    const expect = (variantId?: string) => {
      const k = variantId ?? "";
      if (!expected.has(k)) expected.set(k, JSON.stringify(expectedSignature(component, variantId)));
      return expected.get(k)!;
    };
    const edited = instances.find(({ page, rootId }) =>
      JSON.stringify(signature(page.nodes, rootId)) !== expect(page.nodes[rootId]!.instance!.variantId));
    if (edited) {
      pushToMaster(edited.page, edited.rootId, component);
      expected.clear();
      changed = true;
    }
    for (const { page, rootId } of instances) {
      if (JSON.stringify(signature(page.nodes, rootId)) !== expect(page.nodes[rootId]!.instance!.variantId)) {
        materialize(page, rootId, component);
        changed = true;
      }
    }
  }
  return changed;
}

/**
 * Rebuild every instance of a component from its current master (after the
 * master was replaced from outside, e.g. a library update). Without this,
 * `reconcileComponents` would take the old instances for edits and push them back.
 */
export function refreshInstances(project: Project, componentId: string): number {
  const component = findComponent(project, componentId);
  if (!component) return 0;
  let n = 0;
  for (const page of project.pages) {
    for (const id of pageInstances(page)) {
      const inst = page.nodes[id]!.instance!;
      if (inst.componentId !== componentId) continue;
      if (inst.variantId && !variantOf(component, inst.variantId)) delete inst.variantId;
      materialize(page, id, component);
      n++;
    }
  }
  return n;
}

/* ------------------------------------------------------------- operations */

/** Strip component links from a subtree (used when it becomes a master or a plain copy). */
function unlink(nodes: Record<string, SFNode>, rootId: string): void {
  for (const id of collectSubtree(nodes, rootId)) {
    const n = nodes[id]!;
    delete n.instance;
    delete n.editor.master;
  }
}

/**
 * Turn node `nodeId` of `page` into a new component; the node becomes its
 * first instance. Returns the component id.
 */
export function createComponentFromNode(project: Project, page: Page, nodeId: string, name: string): string {
  if (nodeId === page.rootId) throw new OperationError("La racine de la page ne peut pas devenir un composant");
  const ids = collectSubtree(page.nodes, nodeId);
  if (!ids.length) throw new OperationError("Élément introuvable");
  unlink(page.nodes, nodeId);
  const map = new Map(ids.map((id) => [id, newId()]));
  const nodes: Record<string, SFNode> = {};
  for (const id of ids) {
    const n = page.nodes[id]!;
    const mid = map.get(id)!;
    nodes[mid] = { ...deepClone(n), id: mid, children: n.children.map((c) => map.get(c)!).filter(Boolean), editor: {} };
    n.editor.master = mid;
  }
  const componentId = newId("cmp_");
  project.components.push({
    id: componentId,
    name: name.trim().slice(0, 80) || "Composant",
    category: "Personnalisé",
    rootId: map.get(nodeId)!,
    nodes,
    createdAt: new Date().toISOString(),
    variants: [],
  });
  page.nodes[nodeId]!.instance = { componentId };
  return componentId;
}

/** Insert a new instance under `parentId` at `index`. Returns the instance root id. */
export function insertInstance(project: Project, page: Page, componentId: string, parentId: string, index: number, variantId?: string): string {
  const component = findComponent(project, componentId);
  if (!component) throw new OperationError("Composant introuvable");
  const parent = getNode(page, parentId);
  if (!acceptsChildren(parent)) throw new OperationError(`${parent.type} ne peut pas contenir d'éléments`);
  if (instanceRootOf(page.nodes, parentId)) throw new OperationError("Un composant ne peut pas être placé dans un autre composant");
  const master = component.nodes[component.rootId]!;
  const rootId = newId();
  page.nodes[rootId] = { ...deepClone(master), id: rootId, children: [], instance: { componentId, ...(variantId ? { variantId } : {}) }, editor: { master: component.rootId } };
  parent.children.splice(Math.max(0, Math.min(index, parent.children.length)), 0, rootId);
  materialize(page, rootId, component);
  return rootId;
}

/** Make an instance a plain, independent copy. */
export function detachInstance(page: Page, rootId: string): void {
  if (!getNode(page, rootId).instance) throw new OperationError("Cet élément n'est pas un composant");
  unlink(page.nodes, rootId);
}

/** Switch the variant shown by an instance (undefined = default). */
export function setInstanceVariant(project: Project, page: Page, rootId: string, variantId: string | undefined): void {
  const root = getNode(page, rootId);
  if (!root.instance) throw new OperationError("Cet élément n'est pas un composant");
  const component = findComponent(project, root.instance.componentId);
  if (!component) throw new OperationError("Composant introuvable");
  if (variantId && !variantOf(component, variantId)) throw new OperationError("Variante introuvable");
  if (variantId) root.instance.variantId = variantId;
  else delete root.instance.variantId;
  materialize(page, rootId, component);
}

/** Add a variant (a copy of `fromVariantId`, or of the default look). Returns its id. */
export function addVariant(project: Project, componentId: string, name: string, fromVariantId?: string): string {
  const component = findComponent(project, componentId);
  if (!component) throw new OperationError("Composant introuvable");
  if (component.variants.length >= 20) throw new OperationError("20 variantes maximum");
  const from = variantOf(component, fromVariantId);
  const id = newId("var_");
  component.variants.push({ id, name: name.trim().slice(0, 60) || `Variante ${component.variants.length + 1}`, styles: from ? deepClone(from.styles) : {} });
  return id;
}

export function renameVariant(project: Project, componentId: string, variantId: string, name: string): void {
  const v = findComponent(project, componentId)?.variants.find((x) => x.id === variantId);
  if (!v) throw new OperationError("Variante introuvable");
  v.name = name.trim().slice(0, 60) || v.name;
}

/** Delete a variant; its instances go back to the default look. */
export function removeVariant(project: Project, componentId: string, variantId: string): void {
  const component = findComponent(project, componentId);
  if (!component) throw new OperationError("Composant introuvable");
  component.variants = component.variants.filter((v) => v.id !== variantId);
  for (const page of project.pages) {
    for (const id of pageInstances(page)) {
      const inst = page.nodes[id]!.instance!;
      if (inst.componentId === componentId && inst.variantId === variantId) setInstanceVariant(project, page, id, undefined);
    }
  }
}

/** Delete a component; its instances become plain copies. */
export function removeComponent(project: Project, componentId: string): void {
  for (const page of project.pages) {
    for (const id of pageInstances(page)) if (page.nodes[id]!.instance!.componentId === componentId) unlink(page.nodes, id);
  }
  project.components = project.components.filter((c) => c.id !== componentId);
}

/** The master tree of a component as a fragment (variant styles applied), e.g. for thumbnails. */
export function componentFragment(component: CustomComponent, variantId?: string): Fragment {
  const variant = variantOf(component, variantId);
  const nodes = deepClone(component.nodes);
  if (variant) {
    for (const [id, p] of Object.entries(variant.styles)) {
      const n = nodes[id];
      if (n) {
        n.style = { ...n.style, ...p.style };
        n.hover = { ...n.hover, ...p.hover };
      }
    }
  }
  return { rootId: component.rootId, nodes };
}
