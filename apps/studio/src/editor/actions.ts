"use client";
/**
 * High-level editor actions shared by shortcuts, menus, panels and drag & drop.
 * All document changes go through `commit` + pure core operations.
 */
import {
  acceptsChildren, addVariant, componentFragment, createComponentFromNode, createNode, detachInstance, duplicateNode,
  extractFragment, findParentId, getTemplate, insertFragment, instanceRootOf, moveNode, removeComponent, removeNode,
  removeVariant, renameVariant, setEditorFlag, setInstanceVariant, type Fragment, type Page, type Project,
} from "@studioflow/core";
import { currentPage, topLevelSelection, useEditor } from "./store";

const ed = () => useEditor.getState();

/** Where to insert relative to the current selection: inside a selected container, else after it. */
export function insertionPoint(page: Page, selection: string[]): { parentId: string; index: number } {
  const sel = selection[selection.length - 1];
  const node = sel ? page.nodes[sel] : undefined;
  if (node && acceptsChildren(node)) return { parentId: node.id, index: node.children.length };
  if (node) {
    const parentId = findParentId(page.nodes, node.id);
    if (parentId) return { parentId, index: page.nodes[parentId]!.children.indexOf(node.id) + 1 };
  }
  const root = page.nodes[page.rootId]!;
  return { parentId: root.id, index: root.children.length };
}

export function fragmentForPayload(project: Project, payload: { kind: string; templateId?: string; componentId?: string; assetId?: string }): Fragment | null {
  if (payload.kind === "template" && payload.templateId) return getTemplate(payload.templateId)?.create() ?? null;
  if (payload.kind === "custom" && payload.componentId) {
    const c = project.components.find((x) => x.id === payload.componentId);
    if (!c) return null;
    // A linked copy: the fragment carries the instance link and master ids (kept by insertFragment).
    const frag = componentFragment(c);
    for (const [mid, n] of Object.entries(frag.nodes)) n.editor = { master: mid };
    frag.nodes[frag.rootId]!.instance = { componentId: c.id };
    return frag;
  }
  if (payload.kind === "asset" && payload.assetId) {
    const a = project.assets.find((x) => x.id === payload.assetId);
    if (!a) return null;
    const node =
      a.kind === "video"
        ? createNode("video", { props: { src: `/assets/${a.fileName}`, controls: "true" }, style: { width: "full", borderRadius: "xl" } })
        : createNode("image", { props: { src: `/assets/${a.fileName}`, alt: a.name.replace(/\.[^.]+$/, "") }, style: { width: "full", objectFit: "cover" } });
    return { rootId: node.id, nodes: { [node.id]: node } };
  }
  return null;
}

/** Page-level blocks (sections, header, footer) never nest: they go after the selected top-level block. */
const PAGE_LEVEL_TAGS = new Set(["section", "header", "footer"]);
function pageLevel(page: Page, target: { parentId: string; index: number }, fragment: Fragment) {
  const root = fragment.nodes[fragment.rootId];
  if (!root || root.type !== "container" || !PAGE_LEVEL_TAGS.has(root.tag ?? "") || target.parentId === page.rootId) return target;
  let top = target.parentId;
  for (let up = findParentId(page.nodes, top); up && up !== page.rootId; up = findParentId(page.nodes, up)) top = up;
  const rootNode = page.nodes[page.rootId]!;
  const at = rootNode.children.indexOf(top);
  return { parentId: page.rootId, index: at === -1 ? rootNode.children.length : at + 1 };
}

/** A component copy never goes inside another copy: it is placed right after it. */
function outsideInstance(page: Page, target: { parentId: string; index: number }, fragment: Fragment) {
  if (!fragment.nodes[fragment.rootId]?.instance) return target;
  const inst = instanceRootOf(page.nodes, target.parentId);
  const parentId = inst && findParentId(page.nodes, inst);
  return parentId ? { parentId, index: page.nodes[parentId]!.children.indexOf(inst) + 1 } : target;
}

export function insertFragmentAt(fragment: Fragment, label: string, at?: { parentId: string; index: number }) {
  let newId = "";
  const ok = ed().commit(`Insert ${label}`, (_p, page) => {
    const target = outsideInstance(page, at ?? pageLevel(page, insertionPoint(page, ed().selection), fragment), fragment);
    newId = insertFragment(page, target.parentId, target.index, fragment);
  });
  if (ok) ed().select([newId]);
}

export function deleteSelection() {
  const s = ed();
  const page = currentPage(s);
  if (!page || !s.selection.length) return;
  const ids = topLevelSelection(page, s.selection).filter((id) => id !== page.rootId && !page.nodes[id]?.editor.locked);
  if (!ids.length) return;
  s.commit("Delete", (_p, pg) => ids.forEach((id) => removeNode(pg, id)));
  s.select([]);
}

export function duplicateSelection() {
  const s = ed();
  const page = currentPage(s);
  if (!page) return;
  const ids = topLevelSelection(page, s.selection).filter((id) => id !== page.rootId);
  const created: string[] = [];
  s.commit("Duplicate", (_p, pg) => ids.forEach((id) => created.push(duplicateNode(pg, id))));
  if (created.length) s.select(created);
}

export function copySelection() {
  const s = ed();
  const page = currentPage(s);
  const id = page && topLevelSelection(page, s.selection).find((i) => i !== page.rootId);
  if (!page || !id) return;
  s.set("clipboard", extractFragment(page, id));
  s.notify("Copié");
}

export function pasteClipboard() {
  const s = ed();
  if (!s.clipboard) return;
  insertFragmentAt(s.clipboard, "paste");
}

export function cutSelection() {
  copySelection();
  deleteSelection();
}

/** Wrap the selected siblings in a new container (⌘G). */
export function wrapSelection() {
  const s = ed();
  const page = currentPage(s);
  if (!page) return;
  const ids = topLevelSelection(page, s.selection).filter((id) => id !== page.rootId);
  if (!ids.length) return;
  const parentId = findParentId(page.nodes, ids[0]!);
  if (!parentId || ids.some((id) => findParentId(page.nodes, id) !== parentId)) {
    s.notify("Sélectionnez des éléments voisins pour les grouper", "error");
    return;
  }
  let wrapperId = "";
  s.commit("Group", (_p, pg) => {
    const parent = pg.nodes[parentId]!;
    const ordered = parent.children.filter((c) => ids.includes(c));
    const index = parent.children.indexOf(ordered[0]!);
    const wrapper = createNode("container", { style: { display: "flex", flexDirection: "column", gap: "16px" } });
    pg.nodes[wrapper.id] = wrapper;
    parent.children.splice(index, 0, wrapper.id);
    ordered.forEach((id, i) => moveNode(pg, id, wrapper.id, i));
    wrapperId = wrapper.id;
  });
  if (wrapperId) s.select([wrapperId]);
}

export function moveNodes(ids: string[], parentId: string, index: number) {
  const s = ed();
  s.commit("Move", (_p, pg) => {
    let i = index;
    if (instanceRootOf(pg.nodes, parentId) && ids.some((id) => pg.nodes[id]?.instance)) {
      throw new Error("Un composant ne peut pas être placé dans un autre composant");
    }
    for (const id of ids) {
      const from = findParentId(pg.nodes, id);
      // Removing an earlier sibling from the same parent shifts the target index.
      if (from === parentId && pg.nodes[parentId]!.children.indexOf(id) < i) i--;
      moveNode(pg, id, parentId, i);
      i++;
    }
  });
}

/** Move selection up/down among siblings. */
export function nudgeOrder(delta: -1 | 1) {
  const s = ed();
  const page = currentPage(s);
  const id = s.selection[0];
  if (!page || !id || id === page.rootId) return;
  const parentId = findParentId(page.nodes, id);
  if (!parentId) return;
  const idx = page.nodes[parentId]!.children.indexOf(id);
  const next = idx + delta;
  if (next < 0 || next >= page.nodes[parentId]!.children.length) return;
  s.commit("Reorder", (_p, pg) => moveNode(pg, id, parentId, next));
}

export function toggleHidden(ids: string[]) {
  const s = ed();
  const page = currentPage(s);
  if (!page) return;
  const hide = !ids.every((id) => page.nodes[id]?.editor.hidden);
  s.commit(hide ? "Hide" : "Show", (_p, pg) => ids.filter((id) => id !== pg.rootId).forEach((id) => setEditorFlag(pg, id, "hidden", hide)));
}

export function selectParent() {
  const s = ed();
  const page = currentPage(s);
  const id = s.selection[0];
  if (!page || !id) return;
  const parentId = findParentId(page.nodes, id);
  s.select(parentId ? [parentId] : []);
}

/* ------------------------------------------------------- linked components */

/** Turn the selected element into a reusable component (it becomes its first copy). */
export function makeComponent(name: string): boolean {
  const s = ed();
  const page = currentPage(s);
  const id = s.selection.length === 1 ? s.selection[0] : undefined;
  if (!page || !id || id === page.rootId) return false;
  const ok = s.commit("Create component", (p, pg) => { createComponentFromNode(p, pg, id, name); });
  if (ok) s.notify(`Composant « ${name} » créé : glissez-le depuis « Ajouter » pour le réutiliser`, "ok");
  return ok;
}

/** Instance root id of the current selection, if it belongs to a linked component. */
export function selectedInstance(page: Page | undefined, selection: string[]): string | undefined {
  const id = selection.length === 1 ? selection[0] : undefined;
  return page && id ? instanceRootOf(page.nodes, id) : undefined;
}

export function detach(rootId: string) {
  ed().commit("Detach component", (_p, pg) => detachInstance(pg, rootId));
  ed().notify("Copie détachée : elle n'est plus liée au composant", "ok");
}

export function chooseVariant(rootId: string, variantId: string | undefined) {
  ed().commit("Change variant", (p, pg) => setInstanceVariant(p, pg, rootId, variantId));
}

/** New variant from the look currently shown, applied to this copy. */
export function newVariant(rootId: string) {
  ed().commit("Add variant", (p, pg) => {
    const inst = pg.nodes[rootId]?.instance;
    if (!inst) return;
    const c = p.components.find((x) => x.id === inst.componentId);
    const id = addVariant(p, inst.componentId, `Variante ${(c?.variants.length ?? 0) + 1}`, inst.variantId);
    setInstanceVariant(p, pg, rootId, id);
  });
}

export function renameVariantOf(componentId: string, variantId: string, name: string) {
  ed().commit("Rename variant", (p) => renameVariant(p, componentId, variantId, name), { coalesce: `variant:${variantId}` });
}

export function deleteVariant(componentId: string, variantId: string) {
  ed().commit("Delete variant", (p) => removeVariant(p, componentId, variantId));
}

export function deleteComponent(componentId: string) {
  ed().commit("Delete component", (p) => removeComponent(p, componentId));
}
