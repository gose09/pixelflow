"use client";
import { useLayoutEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/auth/AccountMenu";
import { Tip } from "@/components/ui/button";
import { useEditor } from "../store";
import { usePresence, type Peer } from "./presence";

function usePeersOnPage(): Peer[] {
  const peers = usePresence((s) => s.peers);
  const pageId = useEditor((s) => s.pageId);
  return useMemo(() => Object.values(peers).filter((p) => p.pageId === pageId), [peers, pageId]);
}

/**
 * Cursors and selections of the other people on this page. Rendered inside the
 * zoomed frame, in page pixels; labels are counter-scaled to stay readable.
 */
export function PeerCursors() {
  const peers = usePeersOnPage();
  const zoom = useEditor((s) => s.zoom);
  const project = useEditor((s) => s.project);
  const [boxes, setBoxes] = useState<Array<{ key: string; color: string; x: number; y: number; w: number; h: number }>>([]);

  useLayoutEffect(() => {
    const frame = document.querySelector<HTMLElement>("[data-sf-frame]");
    const fr = frame?.getBoundingClientRect();
    if (!fr) return setBoxes((b) => (b.length ? [] : b));
    const out: typeof boxes = [];
    for (const p of peers) {
      for (const id of p.selection.slice(0, 10)) {
        const el = frame!.querySelector<HTMLElement>(`[data-sf-id="${CSS.escape(id)}"]`);
        const r = el?.getBoundingClientRect();
        if (r) out.push({ key: `${p.clientId}:${id}`, color: p.user.color, x: (r.left - fr.left) / zoom, y: (r.top - fr.top) / zoom, w: r.width / zoom, h: r.height / zoom });
      }
    }
    setBoxes(out);
  }, [peers, zoom, project]);

  if (!peers.length) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-visible" data-testid="peer-cursors">
      {boxes.map((b) => (
        <div key={b.key} className="absolute rounded-[2px]" style={{ left: b.x, top: b.y, width: b.w, height: b.h, boxShadow: `0 0 0 ${1.5 / zoom}px ${b.color}` }} />
      ))}
      {peers.filter((p) => p.cursor).map((p) => (
        <div key={p.clientId} className="absolute left-0 top-0 transition-transform duration-75 ease-linear"
          style={{ transform: `translate(${p.cursor!.x}px, ${p.cursor!.y}px) scale(${1 / zoom})`, transformOrigin: "0 0" }}>
          <svg width="18" height="20" viewBox="0 0 18 20" aria-hidden className="drop-shadow">
            <path d="M1 1l6.5 17 2.4-7.1L17 8.5z" fill={p.user.color} stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          <span className="absolute left-4 top-4 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium text-white shadow" style={{ background: p.user.color }}>
            {p.user.name}
          </span>
        </div>
      ))}
    </div>
  );
}

/** People in the project; click to go to the page they are on. */
export function PeerAvatars() {
  const peers = usePresence((s) => s.peers);
  const pages = useEditor((s) => s.project?.pages);
  // One avatar per person, even with several tabs open.
  const people = [...new Map(Object.values(peers).map((p) => [p.user.id, p])).values()];
  if (!people.length) return null;
  const shown = people.slice(0, 4);
  return (
    <div className="flex items-center -space-x-1.5 pr-1" data-testid="peer-avatars">
      {shown.map((p) => {
        const page = pages?.find((x) => x.id === p.pageId);
        return (
          <Tip key={p.user.id} label={`${p.user.name}${page ? ` · ${page.name}` : ""}`}>
            <button type="button" aria-label={`Rejoindre ${p.user.name}`} className="rounded-full"
              onClick={() => { if (p.pageId && page) useEditor.getState().setPage(p.pageId); }}>
              <Avatar name={p.user.name} color={p.user.color} size={26} />
            </button>
          </Tip>
        );
      })}
      {people.length > shown.length && (
        <span className="flex size-[26px] items-center justify-center rounded-full bg-panel-3 text-[10px] font-semibold ring-2 ring-white">+{people.length - shown.length}</span>
      )}
    </div>
  );
}
