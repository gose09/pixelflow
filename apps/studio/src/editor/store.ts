"use client";

import {
  reconcileComponents,
  DESKTOP_PREVIEW_WIDTH, collectSubtree, createThemeContext, syncCodeToPage, type Breakpoint, type Diagnostic,
  type Fragment, type Page, type Project, type StyleTarget, type ThemeContext,
} from "@studioflow/core";
import { produce, setAutoFreeze } from "immer";
import { create } from "zustand";

// Documents are treated as immutable everywhere; freezing would make every
// structuredClone/assign in core operations throw on accidental reuse.
setAutoFreeze(false);

export type EditorMode = "design" | "code" | "split" | "preview";
export type LeftTab = "add" | "pages" | "assets" | "animations" | "assistant";
export type RightTab = "design" | "interactions" | "layers";
export type SaveStatus = "saved" | "dirty" | "saving" | "error" | "conflict";

export interface CodeDraft {
  pageId: string;
  text: string;
  status: "idle" | "applied" | "syntax-error" | "preserved";
  diagnostics: Diagnostic[];
}

export type DragPayload =
  | { kind: "template"; templateId: string; label: string }
  | { kind: "custom"; componentId: string; label: string }
  | { kind: "asset"; assetId: string; label: string }
  | { kind: "move"; ids: string[]; label: string };

export interface DropTarget {
  parentId: string;
  index: number;
  /** Screen-space indicator, relative to the window. */
  indicator: { x: number; y: number; w: number; h: number; inside: boolean };
}

interface HistoryEntry {
  project: Project;
  pageId: string;
  selection: string[];
}

export interface EditorState {
  project: Project | null;
  serverUpdatedAt: string | null;
  pageId: string;
  selection: string[];
  hoverId: string | null;
  viewportId: string; // "desktop" | breakpoint id
  viewportWidth: number;
  zoom: number;
  mode: EditorMode;
  leftTab: LeftTab;
  rightTab: RightTab;
  /** "Nouvelle page" dialog. */
  newPageOpen: boolean;
  /** The « Ajouter » panel shows the form naming a new component. */
  namingComponent: boolean;
  /** Animation timeline open in the Animations panel. */
  animationEditId: string | null;
  styleState: "default" | "hover";
  showGrid: boolean;
  snapToGrid: boolean;
  gridSize: number;
  past: HistoryEntry[];
  future: HistoryEntry[];
  lastCoalesce: { key: string; at: number } | null;
  save: { status: SaveStatus; error?: string; savedAt?: string };
  code: CodeDraft | null;
  codeFocused: boolean;
  clipboard: Fragment | null;
  drag: DragPayload | null;
  drop: DropTarget | null;
  editingTextId: string | null;
  toast: { id: number; message: string; tone: "info" | "error" | "ok" } | null;

  load(project: Project): void;
  commit(label: string, recipe: (project: Project, page: Page) => void, opts?: { coalesce?: string; coalesceMs?: number }): boolean;
  /** Adopt a newer version saved by another process (e.g. Claude Code via MCP); undoable. */
  adoptExternal(project: Project): void;
  replaceProject(project: Project): void;
  undo(): void;
  redo(): void;
  setPage(pageId: string): void;
  select(ids: string[], mode?: "replace" | "toggle"): void;
  setHover(id: string | null): void;
  setViewport(id: string, width?: number): void;
  setZoom(zoom: number): void;
  set<K extends keyof EditorState>(key: K, value: EditorState[K]): void;
  applyCode(text: string): void;
  setCodeText(text: string): void;
  notify(message: string, tone?: "info" | "error" | "ok"): void;
}

const HISTORY_LIMIT = 200;
const COALESCE_MS = 1000;

export const useEditor = create<EditorState>()((set, get) => ({
  project: null,
  serverUpdatedAt: null,
  pageId: "",
  selection: [],
  hoverId: null,
  viewportId: "desktop",
  viewportWidth: DESKTOP_PREVIEW_WIDTH,
  zoom: 1,
  mode: "design",
  leftTab: "add",
  rightTab: "design",
  newPageOpen: false,
  namingComponent: false,
  animationEditId: null,
  styleState: "default",
  showGrid: false,
  snapToGrid: true,
  gridSize: 8,
  past: [],
  future: [],
  lastCoalesce: null,
  save: { status: "saved" },
  code: null,
  codeFocused: false,
  clipboard: null,
  drag: null,
  drop: null,
  editingTextId: null,
  toast: null,

  load(project) {
    const home = project.pages.find((p) => p.isHome) ?? project.pages[0]!;
    set({
      project, serverUpdatedAt: project.updatedAt, pageId: home.id, selection: [], past: [], future: [],
      save: { status: "saved", savedAt: project.updatedAt }, code: null,
    });
  },

  commit(label, recipe, opts) {
    const { project, pageId, selection, lastCoalesce } = get();
    if (!project) return false;
    let next: Project;
    try {
      next = produce(project, (draft) => {
        const page = draft.pages.find((p) => p.id === pageId) ?? draft.pages[0]!;
        recipe(draft, page);
        // Linked components: an edited copy updates its component and the other copies.
        reconcileComponents(draft, page.id);
      });
    } catch (e) {
      get().notify(e instanceof Error ? e.message : String(e), "error");
      return false;
    }
    if (next === project) return false;
    const now = Date.now();
    const coalesce = opts?.coalesce && lastCoalesce?.key === opts.coalesce && now - lastCoalesce.at < (opts.coalesceMs ?? COALESCE_MS);
    const past = coalesce ? get().past : [...get().past, { project, pageId, selection }].slice(-HISTORY_LIMIT);
    const page = next.pages.find((p) => p.id === pageId);
    const nextPageId = page ? pageId : next.pages[0]!.id;
    const nodes = (page ?? next.pages[0]!).nodes;
    set({
      project: next,
      pageId: nextPageId,
      past,
      future: [],
      lastCoalesce: opts?.coalesce ? { key: opts.coalesce, at: now } : null,
      selection: selection.filter((id) => nodes[id]),
      save: { ...get().save, status: "dirty" },
    });
    void label;
    return true;
  },

  adoptExternal(project) {
    const cur = get();
    if (!cur.project) return;
    set({
      past: [...cur.past, { project: cur.project, pageId: cur.pageId, selection: cur.selection }].slice(-HISTORY_LIMIT),
      future: [],
      project,
      serverUpdatedAt: project.updatedAt,
      pageId: project.pages.find((p) => p.id === cur.pageId)?.id ?? project.pages[0]!.id,
      selection: cur.selection.filter((id) => project.pages.some((p) => p.nodes[id])),
      code: null,
      save: { status: "saved", savedAt: project.updatedAt },
    });
  },

  replaceProject(project) {
    const cur = get();
    if (!cur.project) return;
    set({
      past: [...cur.past, { project: cur.project, pageId: cur.pageId, selection: cur.selection }].slice(-HISTORY_LIMIT),
      future: [],
      project,
      pageId: project.pages.find((p) => p.id === cur.pageId)?.id ?? project.pages[0]!.id,
      selection: [],
      save: { ...cur.save, status: "dirty" },
    });
  },

  undo() {
    const { past, project, pageId, selection, future } = get();
    const prev = past[past.length - 1];
    if (!prev || !project) return;
    set({
      project: prev.project, pageId: prev.pageId, selection: prev.selection, past: past.slice(0, -1),
      future: [{ project, pageId, selection }, ...future], lastCoalesce: null, save: { ...get().save, status: "dirty" },
    });
  },

  redo() {
    const { past, project, pageId, selection, future } = get();
    const next = future[0];
    if (!next || !project) return;
    set({
      project: next.project, pageId: next.pageId, selection: next.selection, future: future.slice(1),
      past: [...past, { project, pageId, selection }], lastCoalesce: null, save: { ...get().save, status: "dirty" },
    });
  },

  setPage(pageId) {
    set({ pageId, selection: [], hoverId: null, code: null, editingTextId: null });
  },

  select(ids, mode = "replace") {
    if (mode === "toggle") {
      const cur = new Set(get().selection);
      for (const id of ids) (cur.has(id) ? cur.delete(id) : cur.add(id));
      set({ selection: [...cur] });
    } else set({ selection: ids });
    if (get().editingTextId && !ids.includes(get().editingTextId!)) set({ editingTextId: null });
  },

  setHover(id) {
    if (get().hoverId !== id) set({ hoverId: id });
  },

  setViewport(id, width) {
    const project = get().project;
    const bp = project?.breakpoints.find((b) => b.id === id);
    set({ viewportId: bp ? id : "desktop", viewportWidth: width ?? bp?.previewWidth ?? DESKTOP_PREVIEW_WIDTH });
  },

  setZoom(zoom) {
    set({ zoom: Math.min(4, Math.max(0.1, Math.round(zoom * 100) / 100)) });
  },

  set(key, value) {
    set({ [key]: value } as Partial<EditorState>);
  },

  setCodeText(text) {
    const { pageId, code } = get();
    set({ code: { pageId, text, status: code?.pageId === pageId ? code.status : "idle", diagnostics: code?.pageId === pageId ? code.diagnostics : [] } });
  },

  applyCode(text) {
    const { project, pageId } = get();
    if (!project) return;
    const page = project.pages.find((p) => p.id === pageId);
    if (!page) return;
    const outcome = syncCodeToPage(project, page, text);
    if (outcome.kind === "syntax-error") {
      set({ code: { pageId, text, status: "syntax-error", diagnostics: outcome.diagnostics } });
      return;
    }
    get().commit(
      outcome.kind === "applied" ? "Edit code" : "Preserve custom code",
      (draft) => {
        const i = draft.pages.findIndex((p) => p.id === pageId);
        draft.pages[i] = outcome.page;
      },
      { coalesce: `code:${pageId}` },
    );
    set({ code: { pageId, text, status: outcome.kind, diagnostics: outcome.diagnostics } });
  },

  notify(message, tone = "info") {
    const id = Date.now();
    set({ toast: { id, message, tone } });
    setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null });
    }, tone === "error" ? 5000 : 2600);
  },
}));

// ------------------------------------------------------------------ selectors

export function currentPage(s: Pick<EditorState, "project" | "pageId">): Page | null {
  return s.project?.pages.find((p) => p.id === s.pageId) ?? s.project?.pages[0] ?? null;
}

export function useCurrentPage(): Page | null {
  return useEditor((s) => currentPage(s));
}

export function styleTargetOf(s: Pick<EditorState, "viewportId" | "styleState">): StyleTarget {
  if (s.styleState === "hover") return { kind: "hover" };
  return s.viewportId === "desktop" ? { kind: "base" } : { kind: "breakpoint", id: s.viewportId };
}

const themeCache = new WeakMap<object, ThemeContext>();
export function themeOf(project: Project): ThemeContext {
  let t = themeCache.get(project.tokens);
  if (!t) {
    t = createThemeContext(project.tokens);
    themeCache.set(project.tokens, t);
  }
  return t;
}

export function breakpointsOf(project: Project | null): Breakpoint[] {
  return project?.breakpoints ?? [];
}

/** Top-most selected ids (drops ids whose ancestor is also selected). */
export function topLevelSelection(page: Page, selection: string[]): string[] {
  return selection.filter((id) => !selection.some((other) => other !== id && collectSubtree(page.nodes, other).includes(id)));
}

let assetToken: string | null = null;
/** Signed token appended to asset URLs when accounts are on (see /api/auth/asset-token). */
export function setAssetToken(token: string | null) {
  assetToken = token;
}

export function assetUrl(projectId: string, src: string | undefined): string | undefined {
  if (!src) return src;
  if (src.startsWith("/assets/")) return `/api/projects/${projectId}/assets/${src.slice(8)}${assetToken ? `?k=${encodeURIComponent(assetToken)}` : ""}`;
  return src;
}
