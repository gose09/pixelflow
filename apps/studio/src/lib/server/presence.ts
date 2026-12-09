import "server-only";

/**
 * Live presence: who is in a project, on which page, where their cursor is.
 * In-memory, one hub per server process (fits `next start` / the Docker image).
 * Clients listen with Server-Sent Events and report their state with POSTs.
 */
export interface PeerIdentity { id: string; name: string; color: string }
export interface PeerState {
  clientId: string;
  user: PeerIdentity;
  pageId: string | null;
  /** Cursor in page pixels (unzoomed), null when outside the canvas. */
  cursor: { x: number; y: number } | null;
  selection: string[];
  viewportWidth: number | null;
}

interface Client extends PeerState {
  projectId: string;
  lastSeen: number;
  send: (event: string, data: unknown) => void;
  close: () => void;
}

/** Read-only listeners (public preview links): they get `saved`, are not shown as peers. */
interface Watcher { projectId: string; send: (event: string, data: unknown) => void }
interface Hub { clients: Map<string, Client>; watchers?: Set<Watcher>; timer?: ReturnType<typeof setInterval> }

const g = globalThis as unknown as { __sfPresence?: Hub };
const hub: Hub = (g.__sfPresence ??= { clients: new Map() });
const watchers: Set<Watcher> = (hub.watchers ??= new Set());

const STALE_MS = 60_000;

hub.timer ??= setInterval(() => {
  const now = Date.now();
  for (const c of hub.clients.values()) {
    if (now - c.lastSeen > STALE_MS) leave(c.clientId);
    else c.send("ping", now);
  }
  for (const w of watchers) w.send("ping", now);
}, 20_000);
// Never keep the process alive just for the heartbeat.
(hub.timer as { unref?: () => void }).unref?.();

const publicState = (c: Client): PeerState => ({
  clientId: c.clientId, user: c.user, pageId: c.pageId, cursor: c.cursor, selection: c.selection, viewportWidth: c.viewportWidth,
});

function peersOf(projectId: string): Client[] {
  return [...hub.clients.values()].filter((c) => c.projectId === projectId);
}

/** Send `event` to every client of the project except `except`. */
function broadcast(projectId: string, event: string, data: unknown, except?: string) {
  for (const c of peersOf(projectId)) if (c.clientId !== except) c.send(event, data);
}

export function join(client: Omit<Client, "lastSeen" | "pageId" | "cursor" | "selection" | "viewportWidth">): void {
  const existing = hub.clients.get(client.clientId);
  if (existing) existing.close();
  const c: Client = { ...client, pageId: null, cursor: null, selection: [], viewportWidth: null, lastSeen: Date.now() };
  hub.clients.set(c.clientId, c);
  c.send("peers", peersOf(c.projectId).filter((p) => p.clientId !== c.clientId).map(publicState));
  broadcast(c.projectId, "peer", publicState(c), c.clientId);
}

export function leave(clientId: string): void {
  const c = hub.clients.get(clientId);
  if (!c) return;
  hub.clients.delete(clientId);
  broadcast(c.projectId, "leave", { clientId }, clientId);
}

/** Update a client's state; returns false if it is not connected (it should reconnect). */
export function update(projectId: string, clientId: string, userId: string, patch: Partial<Pick<PeerState, "pageId" | "cursor" | "selection" | "viewportWidth">>): boolean {
  const c = hub.clients.get(clientId);
  if (!c || c.projectId !== projectId || c.user.id !== userId) return false;
  Object.assign(c, patch, { lastSeen: Date.now() });
  broadcast(projectId, "peer", publicState(c), clientId);
  return true;
}

/** A form of the project received an answer: editors refresh their counter. */
export function notifySubmission(projectId: string): void {
  broadcast(projectId, "submission", { at: Date.now() });
}

/** A save happened: other editors reload the project right away. */
export function notifySaved(projectId: string, updatedAt: string, byClient?: string | null): void {
  broadcast(projectId, "saved", { updatedAt }, byClient ?? undefined);
  for (const w of watchers) if (w.projectId === projectId) w.send("saved", { updatedAt });
}

/** Follow a project's saves without appearing to the editors. Returns the unsubscribe function. */
export function watch(projectId: string, send: Watcher["send"]): () => void {
  const w: Watcher = { projectId, send };
  watchers.add(w);
  return () => { watchers.delete(w); };
}
