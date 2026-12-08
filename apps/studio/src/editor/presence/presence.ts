"use client";
/**
 * Live presence client: avatars of the people in the project, their cursors on
 * the page you are looking at, and instant reload when someone saves.
 */
import { useEffect } from "react";
import { create } from "zustand";
import { checkExternalChanges } from "../hooks/useExternalChanges";
import { useEditor } from "../store";

export interface PeerIdentity { id: string; name: string; color: string }
export interface Peer {
  clientId: string;
  user: PeerIdentity;
  pageId: string | null;
  cursor: { x: number; y: number } | null;
  selection: string[];
  viewportWidth: number | null;
}

interface PresenceState {
  clientId: string;
  me: PeerIdentity | null;
  peers: Record<string, Peer>;
  connected: boolean;
}

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");

export const usePresence = create<PresenceState>()(() => ({ clientId: randomId(), me: null, peers: {}, connected: false }));

const GUEST_COLORS = ["#2563eb", "#9333ea", "#db2777", "#ea580c", "#16a34a", "#0891b2"];

/** Local mode (no accounts): a stable guest identity per browser. */
function guest(): { guest: string; name: string; color: string } {
  try {
    const saved = JSON.parse(localStorage.getItem("sf-guest") ?? "null") as { guest: string; name: string; color: string } | null;
    if (saved?.guest) return saved;
  } catch { /* ignore */ }
  const g = { guest: randomId(), name: "Invité", color: GUEST_COLORS[Math.floor(Math.random() * GUEST_COLORS.length)]! };
  localStorage.setItem("sf-guest", JSON.stringify(g));
  return g;
}

let pending: Record<string, unknown> = {};
let timer: ReturnType<typeof setTimeout> | null = null;
let currentProject = "";

/** Batch state updates (cursor moves) to at most ~20 per second. */
function report(patch: Record<string, unknown>) {
  pending = { ...pending, ...patch };
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    const body = { client: usePresence.getState().clientId, guest: guest().guest, ...pending };
    pending = {};
    if (!currentProject) return;
    void fetch(`/api/projects/${currentProject}/presence`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true,
    }).then((r) => { if (r.status === 409) reconnect?.(); }).catch(() => {});
  }, 50);
}

let reconnect: (() => void) | null = null;

export function usePresenceConnection(projectId: string) {
  useEffect(() => {
    currentProject = projectId;
    let es: EventSource | null = null;
    let stopped = false;
    const full = () => {
      const s = useEditor.getState();
      report({ pageId: s.pageId || null, selection: s.selection.slice(0, 50), viewportWidth: Math.round(s.viewportWidth) });
    };
    const open = () => {
      es?.close();
      const g = guest();
      const q = new URLSearchParams({ client: usePresence.getState().clientId, guest: g.guest, name: g.name, color: g.color });
      es = new EventSource(`/api/projects/${projectId}/presence?${q}`);
      es.addEventListener("me", (e) => {
        usePresence.setState({ me: JSON.parse((e as MessageEvent).data), connected: true });
        full();
      });
      es.addEventListener("peers", (e) => {
        const list = JSON.parse((e as MessageEvent).data) as Peer[];
        usePresence.setState({ peers: Object.fromEntries(list.map((p) => [p.clientId, p])) });
      });
      es.addEventListener("peer", (e) => {
        const p = JSON.parse((e as MessageEvent).data) as Peer;
        usePresence.setState((s) => ({ peers: { ...s.peers, [p.clientId]: p } }));
      });
      es.addEventListener("leave", (e) => {
        const { clientId } = JSON.parse((e as MessageEvent).data) as { clientId: string };
        usePresence.setState((s) => {
          const peers = { ...s.peers };
          delete peers[clientId];
          return { peers };
        });
      });
      es.addEventListener("saved", () => void checkExternalChanges(projectId, true));
      es.onerror = () => usePresence.setState({ connected: false });
    };
    reconnect = () => { if (!stopped) open(); };
    open();

    // Page, selection and viewport changes.
    const unsub = useEditor.subscribe((s, prev) => {
      if (s.pageId !== prev.pageId || s.selection !== prev.selection || s.viewportWidth !== prev.viewportWidth) {
        report({ pageId: s.pageId || null, selection: s.selection.slice(0, 50), viewportWidth: Math.round(s.viewportWidth), ...(s.pageId !== prev.pageId ? { cursor: null } : {}) });
      }
    });

    // Cursor, in page pixels so it lands on the same spot whatever the zoom.
    let inside = false;
    const onMove = (e: PointerEvent) => {
      const frame = document.querySelector<HTMLElement>("[data-sf-frame]");
      const r = frame?.getBoundingClientRect();
      const zoom = useEditor.getState().zoom;
      const canvas = frame?.closest<HTMLElement>("[data-sf-canvas]")?.getBoundingClientRect();
      const over = !!r && !!canvas && e.clientX >= canvas.left && e.clientX <= canvas.right && e.clientY >= canvas.top && e.clientY <= canvas.bottom;
      if (over && r) {
        inside = true;
        report({ cursor: { x: Math.round((e.clientX - r.left) / zoom), y: Math.round((e.clientY - r.top) / zoom) } });
      } else if (inside) {
        inside = false;
        report({ cursor: null });
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    const onHide = () => { if (document.visibilityState === "hidden") report({ cursor: null }); };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      stopped = true;
      reconnect = null;
      es?.close();
      unsub();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onHide);
      usePresence.setState({ peers: {}, connected: false });
      currentProject = "";
    };
  }, [projectId]);
}
