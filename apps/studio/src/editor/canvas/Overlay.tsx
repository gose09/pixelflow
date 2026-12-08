"use client";
/**
 * Screen-space overlay above the canvas: hover / selection outlines, padding
 * visualisation, resize handles, absolute-move and alignment guides.
 * Rects are re-measured every animation frame (cheap: only a few elements).
 */
import { findParentId, instanceRootOf, setStyle, type Page } from "@studioflow/core";
import { ArrowUpLeft, Component, Copy, Plus, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Tip } from "@/components/ui/button";
import { deleteSelection, duplicateSelection, selectParent } from "../actions";
import { TYPE_LABELS } from "../left/LayersPanel";
import { currentPage, styleTargetOf, useEditor } from "../store";

interface Box { x: number; y: number; w: number; h: number }
interface Measured {
  dragging?: boolean;
  hover: (Box & { label: string }) | null;
  selected: (Box & { id: string; label: string; linked: boolean; pad: [number, number, number, number] })[];
}

const HANDLES = ["n", "e", "s", "w", "ne", "se", "sw", "nw"] as const;
type Handle = (typeof HANDLES)[number];

function frameEl(): HTMLElement | null {
  return document.querySelector("[data-sf-frame]");
}
function elFor(id: string): HTMLElement | null {
  return frameEl()?.querySelector(`[data-sf-id="${CSS.escape(id)}"]`) ?? null;
}
function labelOf(page: Page, id: string): string {
  const n = page.nodes[id];
  if (!n) return "";
  const tag = (n.tag ?? (n.type === "heading" ? "h2" : n.type === "container" ? "div" : "")).toUpperCase();
  const name = n.name ?? TYPE_LABELS[n.type] ?? n.type;
  return tag ? `${tag} · ${name}` : name;
}

export function Overlay({ container }: { container: React.RefObject<HTMLDivElement | null> }) {
  const [m, setM] = useState<Measured>({ hover: null, selected: [] });
  const [guides, setGuides] = useState<{ x: number[]; y: number[]; size?: { x: number; y: number; text: string } }>({ x: [], y: [] });
  const last = useRef("");

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const s = useEditor.getState();
      const page = currentPage(s);
      const host = container.current;
      if (!page || !host || s.mode === "preview" || s.mode === "code") return;
      const origin = host.getBoundingClientRect();
      const rel = (r: DOMRect): Box => ({ x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height });
      const next: Measured = { hover: null, selected: [], dragging: !!s.drag };
      if (s.hoverId && !s.selection.includes(s.hoverId) && !s.drag) {
        const el = elFor(s.hoverId);
        if (el) next.hover = { ...rel(el.getBoundingClientRect()), label: labelOf(page, s.hoverId) };
      }
      for (const id of s.selection) {
        const el = elFor(id);
        if (!el) continue;
        const cs = getComputedStyle(el);
        const z = s.zoom;
        next.selected.push({
          ...rel(el.getBoundingClientRect()), id, label: labelOf(page, id), linked: !!instanceRootOf(page.nodes, id),
          pad: [parseFloat(cs.paddingTop) * z, parseFloat(cs.paddingRight) * z, parseFloat(cs.paddingBottom) * z, parseFloat(cs.paddingLeft) * z],
        });
      }
      const key = JSON.stringify(next);
      if (key !== last.current) {
        last.current = key;
        setM(next);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [container]);

  const single = m.selected.length === 1 ? m.selected[0]! : null;
  const zoom = useEditor((s) => s.zoom);
  const page = useEditor((s) => currentPage(s));
  const node = single && page ? page.nodes[single.id] : undefined;
  const isRoot = single && page ? single.id === page.rootId : false;
  const absolute = !!node && ["absolute", "fixed"].includes(getComputedStyle(elFor(node.id) ?? document.body).position);
  const handles: readonly Handle[] = absolute ? HANDLES : ["e", "s", "se"];

  function startResize(e: React.PointerEvent, handle: Handle) {
    e.preventDefault();
    e.stopPropagation();
    const s = useEditor.getState();
    const pg = currentPage(s);
    const el = node && elFor(node.id);
    if (!pg || !el || !node || !container.current) return;
    const z = s.zoom;
    const start = { w: el.offsetWidth, h: el.offsetHeight, l: el.offsetLeft, t: el.offsetTop, x: e.clientX, y: e.clientY };
    const origin = container.current.getBoundingClientRect();
    const rect0 = el.getBoundingClientRect();
    const candidates = guideCandidates(pg, node.id);
    const target = styleTargetOf(s);
    const snap = (v: number) => (s.snapToGrid ? Math.round(v / s.gridSize) * s.gridSize : Math.round(v));

    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - start.x) / z;
      const dy = (ev.clientY - start.y) / z;
      let w = start.w, h = start.h, l = start.l, t = start.t;
      if (handle.includes("e")) w = start.w + dx;
      if (handle.includes("s")) h = start.h + dy;
      if (handle.includes("w")) { w = start.w - dx; l = start.l + dx; }
      if (handle.includes("n")) { h = start.h - dy; t = start.t + dy; }
      w = Math.max(8, snap(w));
      h = Math.max(8, snap(h));
      // Snap the moving edges to sibling/parent edges (screen space).
      const gx: number[] = [];
      const gy: number[] = [];
      if (handle.includes("e")) {
        const edge = rect0.left + w * z;
        const hit = candidates.x.find((c) => Math.abs(c - edge) < 5);
        if (hit !== undefined) { w = Math.round((hit - rect0.left) / z); gx.push(hit - origin.left); }
      }
      if (handle.includes("s")) {
        const edge = rect0.top + h * z;
        const hit = candidates.y.find((c) => Math.abs(c - edge) < 5);
        if (hit !== undefined) { h = Math.round((hit - rect0.top) / z); gy.push(hit - origin.top); }
      }
      setGuides({ x: gx, y: gy, size: { x: ev.clientX - origin.left + 14, y: ev.clientY - origin.top + 14, text: `${w} × ${h}` } });
      useEditor.getState().commit("Resize", (_p, pgd) => {
        if (handle.includes("e") || handle.includes("w")) setStyle(pgd, node.id, target, "width", `${w}px`);
        if (handle.includes("s") || handle.includes("n")) setStyle(pgd, node.id, target, "height", `${h}px`);
        if (handle.includes("w")) setStyle(pgd, node.id, target, "left", `${snap(l)}px`);
        if (handle.includes("n")) setStyle(pgd, node.id, target, "top", `${snap(t)}px`);
      }, { coalesce: `resize:${node.id}` });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setGuides({ x: [], y: [] });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {m.hover && (
        <div className="absolute border border-select/70" style={{ left: m.hover.x, top: m.hover.y, width: m.hover.w, height: m.hover.h }}>
          <span className="absolute -top-4 left-0 whitespace-nowrap text-[10px] font-medium text-select">{m.hover.label}</span>
        </div>
      )}
      {m.selected.map((b) => (
        <div key={b.id} className="absolute border-[1.5px] border-select" style={{ left: b.x, top: b.y, width: b.w, height: b.h }}>
          {single && (
            <>
              {/* padding visualisation */}
              <div className="absolute inset-x-0 top-0 bg-ok/15" style={{ height: b.pad[0] }} />
              <div className="absolute inset-y-0 right-0 bg-ok/15" style={{ width: b.pad[1] }} />
              <div className="absolute inset-x-0 bottom-0 bg-ok/15" style={{ height: b.pad[2] }} />
              <div className="absolute inset-y-0 left-0 bg-ok/15" style={{ width: b.pad[3] }} />
            </>
          )}
          <span className={`absolute -top-[21px] left-[-1.5px] flex h-[19px] items-center gap-1 whitespace-nowrap rounded-t-[5px] px-1.5 text-[10px] font-semibold ${b.linked ? "bg-component text-white" : "bg-badge text-[#3b2f00]"}`}>
            {b.linked && <Component className="size-2.5" aria-label="Composant lié" />}
            {b.label}
          </span>
          {single && !m.dragging && (
            <span className="absolute -right-[1.5px] -top-[21px] flex h-[19px] items-center whitespace-nowrap rounded-t-[5px] bg-select px-1.5 text-[10px] font-medium tabular-nums text-white">
              {Math.round(b.w / zoom)} × {Math.round(b.h / zoom)}
            </span>
          )}
        </div>
      ))}
      {single && !m.dragging && node && (
        <SelectionToolbar box={single} host={container} isRoot={!!isRoot} locked={!!node.editor.locked} linked={single.linked} />
      )}
      {single && !isRoot && node && !node.editor.locked &&
        handles.map((h) => (
          <div
            key={h}
            onPointerDown={(e) => startResize(e, h)}
            className="pointer-events-auto absolute size-2 rounded-full border-[1.5px] border-select bg-white shadow-sm"
            style={{
              left: single.x + (h.includes("w") ? 0 : h.includes("e") ? single.w : single.w / 2) - 4,
              top: single.y + (h.includes("n") ? 0 : h.includes("s") ? single.h : single.h / 2) - 4,
              cursor: `${h}-resize`,
            }}
          />
        ))}
      {guides.x.map((x) => <div key={`gx${x}`} className="absolute inset-y-0 w-px bg-[#ff3df2]" style={{ left: x }} />)}
      {guides.y.map((y) => <div key={`gy${y}`} className="absolute inset-x-0 h-px bg-[#ff3df2]" style={{ top: y }} />)}
      {guides.size && (
        <div className="absolute rounded bg-select px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white" style={{ left: guides.size.x, top: guides.size.y }}>
          {guides.size.text}
        </div>
      )}
    </div>
  );
}

/** Floating actions under the selection: add, duplicate, ask Claude, delete. */
function SelectionToolbar({ box, host, isRoot, locked, linked }: { box: Box; host: React.RefObject<HTMLDivElement | null>; isRoot: boolean; locked: boolean; linked: boolean }) {
  const H = 34;
  const hostH = host.current?.clientHeight ?? 0;
  const hostW = host.current?.clientWidth ?? 0;
  const below = box.y + box.h + 10;
  const top = below + H > hostH - 4 ? Math.max(4, box.y - H - 28) : below;
  const left = Math.min(Math.max(4, box.x + box.w / 2 - 82), Math.max(4, hostW - 168));
  const btn = "flex size-7 items-center justify-center rounded-md text-fg-2 hover:bg-panel-3 hover:text-fg";
  const s = useEditor.getState;
  return (
    <div
      data-testid="selection-toolbar"
      className="sf-pop pointer-events-auto absolute flex items-center gap-0.5 rounded-lg border border-line bg-panel p-0.5 shadow-lg"
      style={{ left, top }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Tip label="Ajouter un bloc après"><button type="button" aria-label="Ajouter un bloc" className={btn} onClick={() => s().set("leftTab", "add")}><Plus className="size-4" /></button></Tip>
      {!isRoot && <Tip label="Dupliquer" shortcut="⌘D"><button type="button" aria-label="Dupliquer" className={btn} disabled={locked} onClick={() => duplicateSelection()}><Copy className="size-3.5" /></button></Tip>}
      {!isRoot && <Tip label="Sélectionner le parent" shortcut="Échap"><button type="button" aria-label="Sélectionner le parent" className={btn} onClick={() => selectParent()}><ArrowUpLeft className="size-3.5" /></button></Tip>}
      {!isRoot && !linked && <Tip label="Créer un composant réutilisable"><button type="button" aria-label="Créer un composant" className={`${btn} text-component`} onClick={() => { s().set("leftTab", "add"); s().set("namingComponent", true); }}><Component className="size-3.5" /></button></Tip>}
      <Tip label="Demander à Claude"><button type="button" aria-label="Demander à Claude" className={`${btn} text-accent`} onClick={() => s().set("leftTab", "assistant")}><Sparkles className="size-3.5" /></button></Tip>
      {!isRoot && <span className="mx-0.5 h-4 w-px bg-line" />}
      {!isRoot && <Tip label="Supprimer" shortcut="⌫"><button type="button" aria-label="Supprimer" className={`${btn} hover:text-danger`} disabled={locked} onClick={() => deleteSelection()}><Trash2 className="size-3.5" /></button></Tip>}
    </div>
  );
}

/** Edges and centers of the parent and siblings, in screen coordinates. */
function guideCandidates(page: Page, id: string): { x: number[]; y: number[] } {
  const parentId = findParentId(page.nodes, id);
  const ids = parentId ? [parentId, ...page.nodes[parentId]!.children.filter((c) => c !== id)] : [];
  const x: number[] = [];
  const y: number[] = [];
  for (const i of ids) {
    const r = elFor(i)?.getBoundingClientRect();
    if (!r) continue;
    x.push(r.left, r.right, r.left + r.width / 2);
    y.push(r.top, r.bottom, r.top + r.height / 2);
  }
  return { x, y };
}

/** Drag an absolutely positioned element (updates left/top with grid + guide snapping). */
export function startAbsoluteMove(e: PointerEvent | React.PointerEvent, id: string, onGuides?: (g: { x: number[]; y: number[] }) => void) {
  const s = useEditor.getState();
  const el = elFor(id);
  if (!el) return;
  const z = s.zoom;
  const start = { l: el.offsetLeft, t: el.offsetTop, x: e.clientX, y: e.clientY };
  const target = styleTargetOf(s);
  let moved = false;
  const snap = (v: number) => (s.snapToGrid ? Math.round(v / s.gridSize) * s.gridSize : Math.round(v));
  const move = (ev: PointerEvent) => {
    if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 3) return;
    moved = true;
    const l = snap(start.l + (ev.clientX - start.x) / z);
    const t = snap(start.t + (ev.clientY - start.y) / z);
    useEditor.getState().commit("Move", (_p, pg) => {
      setStyle(pg, id, target, "left", `${l}px`);
      setStyle(pg, id, target, "top", `${t}px`);
      setStyle(pg, id, target, "right", undefined);
      setStyle(pg, id, target, "bottom", undefined);
    }, { coalesce: `move:${id}` });
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    onGuides?.({ x: [], y: [] });
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}
