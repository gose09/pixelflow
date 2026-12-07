"use client";
/**
 * Pointer-based drag & drop controller shared by the component library,
 * the asset library, the canvas and the layers panel.
 *
 * Drop targets are computed from the DOM under the pointer:
 *  - [data-layer-id] rows in the layers panel (before / inside / after)
 *  - [data-sf-id] elements in the canvas, using the parent's flex/grid axis
 */
import { acceptsChildren, collectSubtree, findParentId, type Page } from "@studioflow/core";
import { create } from "zustand";
import { fragmentForPayload, insertFragmentAt, moveNodes } from "../actions";
import { currentPage, useEditor, type DragPayload, type DropTarget } from "../store";

interface DragState {
  payload: DragPayload | null;
  x: number;
  y: number;
  drop: DropTarget | null;
}

export const useDrag = create<DragState>(() => ({ payload: null, x: 0, y: 0, drop: null }));

const THRESHOLD = 4;

/**
 * Call from onPointerDown. The drag only starts after the pointer moved a few
 * pixels, so a plain click still works (onClick handlers fire normally).
 */
export function beginDrag(e: React.PointerEvent | PointerEvent, payload: DragPayload) {
  if (e.button !== 0) return;
  const startX = e.clientX;
  const startY = e.clientY;
  let started = false;

  const move = (ev: PointerEvent) => {
    if (!started) {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < THRESHOLD) return;
      started = true;
      document.body.style.cursor = "grabbing";
      document.body.style.userSelect = "none";
    }
    const drop = computeDrop(ev.clientX, ev.clientY, payload);
    useDrag.setState({ payload, x: ev.clientX, y: ev.clientY, drop });
  };
  const end = (ev: PointerEvent | KeyboardEvent) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("keydown", key, true);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    const drop = useDrag.getState().drop;
    useDrag.setState({ payload: null, drop: null });
    if (!started || ev.type === "keydown" || !drop) return;
    // Swallow the click that follows a drag.
    window.addEventListener("click", (c) => c.stopPropagation(), { capture: true, once: true });
    performDrop(payload, drop);
  };
  const up = (ev: PointerEvent) => end(ev);
  const key = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") {
      ev.stopPropagation();
      end(ev);
    }
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("keydown", key, true);
}

function performDrop(payload: DragPayload, drop: DropTarget) {
  const s = useEditor.getState();
  if (payload.kind === "move") {
    moveNodes(payload.ids, drop.parentId, drop.index);
    s.select(payload.ids);
    return;
  }
  if (!s.project) return;
  const fragment = fragmentForPayload(s.project, payload);
  if (fragment) insertFragmentAt(fragment, payload.label, { parentId: drop.parentId, index: drop.index });
}

function forbiddenIds(page: Page, payload: DragPayload): Set<string> {
  if (payload.kind !== "move") return new Set();
  return new Set(payload.ids.flatMap((id) => collectSubtree(page.nodes, id)));
}

type Axis = "x" | "y";
function axisOf(el: Element): Axis {
  const cs = getComputedStyle(el);
  if (cs.display.includes("flex")) return cs.flexDirection.startsWith("row") ? "x" : "y";
  if (cs.display.includes("grid")) return cs.gridTemplateColumns.split(" ").length > 1 ? "x" : "y";
  return "y";
}

export function computeDrop(x: number, y: number, payload: DragPayload): DropTarget | null {
  const s = useEditor.getState();
  const page = currentPage(s);
  if (!page) return null;
  const forbidden = forbiddenIds(page, payload);
  const stack = document.elementsFromPoint(x, y);

  const row = stack.find((el) => el instanceof HTMLElement && el.dataset.layerId) as HTMLElement | undefined;
  if (row) return layerDrop(row, y, page, forbidden);

  const hit = stack.find((el) => el instanceof HTMLElement && el.dataset.sfId && !forbidden.has(el.dataset.sfId)) as HTMLElement | undefined;
  if (!hit) return null;
  return canvasDrop(hit, x, y, page, forbidden);
}

function layerDrop(row: HTMLElement, y: number, page: Page, forbidden: Set<string>): DropTarget | null {
  const id = row.dataset.layerId!;
  if (forbidden.has(id)) return null;
  const node = page.nodes[id];
  if (!node) return null;
  const r = row.getBoundingClientRect();
  const depth = Number(row.dataset.depth ?? 0);
  const indent = r.left + 12 + depth * 12;
  const rel = (y - r.top) / r.height;
  const canNest = acceptsChildren(node);
  const parentId = findParentId(page.nodes, id);
  if (id === page.rootId || (canNest && (rel > 0.25 && rel < 0.75 || !parentId))) {
    if (!canNest) return null;
    return { parentId: id, index: node.children.length, indicator: { x: r.left, y: r.top, w: r.width, h: r.height, inside: true } };
  }
  if (!parentId) return null;
  const before = rel < 0.5;
  const index = page.nodes[parentId]!.children.indexOf(id) + (before ? 0 : 1);
  return { parentId, index, indicator: { x: indent, y: before ? r.top : r.bottom, w: r.right - indent, h: 0, inside: false } };
}

function lineAt(rect: DOMRect, axis: Axis, side: "start" | "end"): DropTarget["indicator"] {
  if (axis === "x") return { x: side === "start" ? rect.left : rect.right, y: rect.top, w: 0, h: rect.height, inside: false };
  return { x: rect.left, y: side === "start" ? rect.top : rect.bottom, w: rect.width, h: 0, inside: false };
}

function canvasDrop(el: HTMLElement, x: number, y: number, page: Page, forbidden: Set<string>): DropTarget | null {
  const id = el.dataset.sfId!;
  const node = page.nodes[id];
  if (!node) return null;
  const rect = el.getBoundingClientRect();
  const parentId = findParentId(page.nodes, id);
  const zoom = useEditor.getState().zoom;
  const edge = Math.min(10, Math.max(4, 8 * zoom));

  if (acceptsChildren(node)) {
    const parentAxis = el.parentElement ? axisOf(el.parentElement) : "y";
    const nearEdge =
      parentId &&
      (parentAxis === "y" ? y - rect.top < edge || rect.bottom - y < edge : x - rect.left < edge || rect.right - x < edge);
    if (!nearEdge) {
      const axis = axisOf(el);
      const kids = Array.from(el.children).filter((c): c is HTMLElement => c instanceof HTMLElement && !!c.dataset.sfId && !forbidden.has(c.dataset.sfId));
      if (kids.length === 0) return { parentId: id, index: node.children.length, indicator: { x: rect.left, y: rect.top, w: rect.width, h: rect.height, inside: true } };
      // Pick the nearest child (works for wrapped rows and grids), then before/after it.
      let best = kids[0]!;
      let bestDist = Infinity;
      for (const k of kids) {
        const r = k.getBoundingClientRect();
        const dx = Math.max(r.left - x, 0, x - r.right);
        const dy = Math.max(r.top - y, 0, y - r.bottom);
        const d = Math.hypot(dx, dy);
        if (d < bestDist) {
          bestDist = d;
          best = k;
        }
      }
      const r = best.getBoundingClientRect();
      const before = axis === "x" ? x < r.left + r.width / 2 : y < r.top + r.height / 2;
      const childIndex = node.children.indexOf(best.dataset.sfId!);
      return { parentId: id, index: childIndex + (before ? 0 : 1), indicator: lineAt(r, axis, before ? "start" : "end") };
    }
  }
  if (!parentId) return null;
  const parentEl = el.parentElement?.closest("[data-sf-id]");
  const axis = parentEl ? axisOf(parentEl) : "y";
  const before = axis === "x" ? x < rect.left + rect.width / 2 : y < rect.top + rect.height / 2;
  const index = page.nodes[parentId]!.children.indexOf(id) + (before ? 0 : 1);
  return { parentId, index, indicator: lineAt(rect, axis, before ? "start" : "end") };
}
