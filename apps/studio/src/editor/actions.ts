"use client";
/**
 * High-level editor actions shared by shortcuts, menus, panels and drag & drop.
 * All document changes go through `commit` + pure core operations.
 */
import {
  acceptsChildren, createNode, duplicateNode, extractFragment, findParentId, getTemplate, insertFragment, moveNode,
  removeNode, setEditorFlag, type Fragment, type Page, type Project,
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
    return c ? { rootId: c.rootId, nodes: c.nodes } : null;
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

export function insertFragmentAt(fragment: Fragment, label: string, at?: { parentId: string; index: number }) {
  let newId = "";
  const ok = ed().commit(`Insert ${label}`, (_p, page) => {
    const target = at ?? insertionPoint(page, ed().selection);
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
