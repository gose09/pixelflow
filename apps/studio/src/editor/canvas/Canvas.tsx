"use client";
import { PeerCursors } from "../presence/PeerLayers";
import { TEXT_OR_CHILDREN_TYPES, TEXT_TYPES } from "@studioflow/core";
import { AlertTriangle, FileText, Home, Plus } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { currentPage, topLevelSelection, useEditor } from "../store";
import { beginDrag } from "./dnd";
import { NodeView } from "./NodeView";
import { Overlay, startAbsoluteMove } from "./Overlay";

const PAD = 48;
const TOP = 76; // room for the page tabs

export function Canvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const page = useEditor((s) => currentPage(s));
  const viewportWidth = useEditor((s) => s.viewportWidth);
  const zoom = useEditor((s) => s.zoom);
  const showGrid = useEditor((s) => s.showGrid);
  const gridSize = useEditor((s) => s.gridSize);
  const [pan, setPan] = useState({ x: PAD, y: TOP });
  const [spaceDown, setSpaceDown] = useState(false);
  const fitted = useRef<string>("");

  // Fit the frame to the available width when the viewport changes.
  const fit = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const avail = el.clientWidth - PAD * 2;
    const z = Math.min(1, Math.max(0.1, avail / viewportWidth));
    useEditor.getState().setZoom(z);
    setPan({ x: Math.max(PAD, (el.clientWidth - viewportWidth * z) / 2), y: TOP });
  }, [viewportWidth]);

  useLayoutEffect(() => {
    const key = `${viewportWidth}`;
    if (fitted.current !== key) {
      fitted.current = key;
      fit();
    }
  }, [viewportWidth, fit]);

  useEffect(() => {
    const onFit = () => fit();
    window.addEventListener("sf:fit", onFit);
    return () => window.removeEventListener("sf:fit", onFit);
  }, [fit]);

  // Keep the frame centered horizontally when zooming with buttons/shortcuts.
  const prevZoom = useRef(zoom);
  useEffect(() => {
    const el = containerRef.current;
    if (!el || prevZoom.current === zoom) return;
    const cx = el.clientWidth / 2;
    setPan((p) => ({ x: cx - ((cx - p.x) / prevZoom.current) * zoom, y: p.y }));
    prevZoom.current = zoom;
  }, [zoom]);

  // Space = temporary pan tool.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target as HTMLElement)?.closest("input,textarea,[contenteditable],.cm-editor")) {
        e.preventDefault();
        setSpaceDown(true);
      }
    };
    const up = (e: KeyboardEvent) => e.code === "Space" && setSpaceDown(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Wheel: pan; ctrl/⌘ + wheel (and trackpad pinch): zoom around the cursor.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = useEditor.getState();
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const next = Math.min(4, Math.max(0.1, s.zoom * Math.exp(-e.deltaY * 0.01)));
        prevZoom.current = next;
        setPan((p) => ({ x: mx - ((mx - p.x) / s.zoom) * next, y: my - ((my - p.y) / s.zoom) * next }));
        s.setZoom(next);
      } else {
        setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const startPan = (e: React.PointerEvent) => {
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    const start = pan;
    const move = (ev: PointerEvent) => setPan({ x: start.x + ev.clientX - sx, y: start.y + ev.clientY - sy });
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1 || spaceDown) return startPan(e);
    if (e.button !== 0) return;
    const s = useEditor.getState();
    const target = (e.target as HTMLElement).closest<HTMLElement>("[data-sf-id]");
    if (!target || !page) {
      if (!(e.target as HTMLElement).closest("[data-sf-frame]")) s.select([]);
      return;
    }
    if (s.editingTextId && target.dataset.sfId === s.editingTextId) return;
    e.preventDefault();
    const id = target.dataset.sfId!;
    if (e.shiftKey || e.metaKey) {
      s.select([id], "toggle");
      return;
    }
    if (!s.selection.includes(id)) s.select([id]);
    const node = page.nodes[id];
    if (!node || id === page.rootId || node.editor.locked || page.codeOverride) return;
    const pos = getComputedStyle(target).position;
    if (pos === "absolute" || pos === "fixed") return startAbsoluteMove(e, id);
    const ids = topLevelSelection(page, useEditor.getState().selection).filter((i) => i !== page.rootId);
    beginDrag(e, { kind: "move", ids: ids.length ? ids : [id], label: ids.length > 1 ? `${ids.length} elements` : node.name ?? node.type });
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>("[data-sf-id]");
    const node = target && page?.nodes[target.dataset.sfId!];
    if (!node || page?.codeOverride) return;
    if (TEXT_TYPES.has(node.type) || (TEXT_OR_CHILDREN_TYPES.has(node.type) && node.props.text !== undefined)) {
      useEditor.getState().select([node.id]);
      useEditor.getState().set("editingTextId", node.id);
    }
  };

  if (!page) return null;
  return (
    <div
      ref={containerRef}
      data-testid="canvas"
      data-sf-canvas
      className="sf-dots relative h-full w-full overflow-hidden bg-canvas"
      style={{ cursor: spaceDown ? "grab" : undefined }}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => {
        const t = (e.target as HTMLElement).closest<HTMLElement>("[data-sf-id]");
        useEditor.getState().setHover(t?.dataset.sfId ?? null);
      }}
      onPointerLeave={() => useEditor.getState().setHover(null)}
      onDoubleClick={onDoubleClick}
      onClickCapture={(e) => {
        // Links and buttons inside the design must never navigate or submit.
        if ((e.target as HTMLElement).closest("[data-sf-frame]")) e.preventDefault();
      }}
      onSubmitCapture={(e) => e.preventDefault()}
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
        <div className="flex items-end justify-between text-muted" style={{ width: viewportWidth, fontSize: 11 / zoom }}>
          <span className="rounded-t-[0.5em] bg-white px-[0.9em] py-[0.35em] font-medium text-fg-2 shadow-[0_-1px_0_0_rgb(0_0_0/0.04)]">{page.name}</span>
          <span className="pb-[0.3em] tabular-nums">{viewportWidth}px</span>
        </div>
        <div
          data-sf-frame
          className="relative select-none bg-white text-black shadow-[0_1px_2px_rgb(15_23_42/0.06),0_12px_40px_-12px_rgb(15_23_42/0.18)]"
          style={{ width: viewportWidth, minHeight: 600, isolation: "isolate" }}
        >
          <NodeView id={page.rootId} />
          <PeerCursors />
          {showGrid && (
            <div
              className="sf-grid-bg pointer-events-none absolute inset-0"
              style={{ backgroundSize: `${gridSize}px ${gridSize}px` }}
            />
          )}
        </div>
      </div>
      <Overlay container={containerRef} />
      <PageTabs />
      {page.codeOverride && <OverrideBanner reason={page.codeOverride.reason} />}
    </div>
  );
}

/** All pages one click away, plus "new page". */
function PageTabs() {
  const pages = useEditor((s) => s.project?.pages ?? []);
  const pageId = useEditor((s) => s.pageId);
  return (
    <div className="absolute inset-x-3 top-3 z-20 flex items-center gap-1 overflow-x-auto rounded-xl border border-line bg-panel/95 p-1 shadow-sm backdrop-blur" role="tablist" aria-label="Pages" data-testid="page-tabs"
      onPointerDown={(e) => e.stopPropagation()}>
      {pages.map((p) => (
        <button key={p.id} type="button" role="tab" aria-selected={p.id === pageId} onClick={() => useEditor.getState().setPage(p.id)}
          className={cn("flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs text-fg-2 transition-colors hover:bg-panel-3 hover:text-fg", p.id === pageId && "bg-accent-soft font-medium text-accent hover:bg-accent-soft hover:text-accent")}>
          {p.isHome ? <Home className="size-3.5" /> : <FileText className="size-3.5" />}
          {p.name}
        </button>
      ))}
      <button type="button" onClick={() => useEditor.getState().set("newPageOpen", true)} data-testid="new-page"
        className="flex h-7 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-accent hover:bg-accent-soft">
        <Plus className="size-3.5" /> Nouvelle page
      </button>
    </div>
  );
}

function OverrideBanner({ reason }: { reason: string }) {
  const revert = () =>
    useEditor.getState().commit("Discard custom code", (_p, page) => {
      delete page.codeOverride;
    });
  return (
    <div className="absolute inset-x-3 top-16 z-20 flex items-start gap-3 rounded-lg border border-warn/40 bg-amber-50/95 p-3 text-xs shadow-xl backdrop-blur">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
      <div className="flex-1">
        <p className="font-medium text-fg">Synchro visuelle en pause : cette page contient du code personnalisé</p>
        <p className="mt-0.5 text-2xs text-muted">{reason}. Votre code est conservé et utilisé à l'export. Le canvas affiche la dernière version visuelle.</p>
      </div>
      <Button variant="outline" size="sm" onClick={revert}>Abandonner le code et reprendre</Button>
    </div>
  );
}
