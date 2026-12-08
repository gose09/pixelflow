"use client";
import { applyLibraryImport, outdatedLibraryComponents, type Asset, type LibraryImport } from "@studioflow/core";
import { create } from "zustand";
import { fragmentForPayload, insertFragmentAt } from "../actions";
import { useEditor } from "../store";

export interface LibrarySummary {
  projectId: string;
  name: string;
  updatedAt: string;
  components: Array<{ id: string; name: string; category: string; variants: number; hash: string }>;
}

interface LibrariesState {
  libraries: LibrarySummary[] | null;
  busy: string | null;
  load(projectId: string): Promise<void>;
}

/** Projects shared as libraries, as last fetched. */
export const useLibraries = create<LibrariesState>()((set) => ({
  libraries: null,
  busy: null,
  async load(projectId) {
    try {
      const res = await fetch(`/api/libraries?exclude=${encodeURIComponent(projectId)}`, { cache: "no-store" });
      if (res.ok) set({ libraries: (await res.json()).libraries });
    } catch {
      // Offline: keep the previous list.
    }
  },
}));

/** "libraryId:componentId" → current hash in the library. */
export function libraryHashes(libraries: LibrarySummary[] | null): Map<string, string> {
  const map = new Map<string, string>();
  for (const l of libraries ?? []) for (const c of l.components) map.set(`${l.projectId}:${c.id}`, c.hash);
  return map;
}

async function fetchImport(libraryId: string, componentIds: string[]): Promise<LibraryImport & { assets: Asset[] }> {
  const projectId = useEditor.getState().project!.id;
  const res = await fetch(`/api/projects/${projectId}/libraries`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ libraryId, componentIds }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Erreur ${res.status}`);
  return data;
}

function apply(label: string, data: LibraryImport & { assets: Asset[] }): Map<string, string> {
  let ids = new Map<string, string>();
  useEditor.getState().commit(label, (p) => {
    for (const a of data.assets) if (!p.assets.some((x) => x.fileName === a.fileName)) p.assets.push(a);
    ids = applyLibraryImport(p, data);
  });
  return ids;
}

async function run<T>(key: string, fn: () => Promise<T>): Promise<T | undefined> {
  useLibraries.setState({ busy: key });
  try {
    return await fn();
  } catch (e) {
    useEditor.getState().notify(e instanceof Error ? e.message : String(e), "error");
    return undefined;
  } finally {
    useLibraries.setState({ busy: null });
  }
}

/** Insert a library component: copied into the project the first time (or when outdated), then linked. */
export function insertLibraryComponent(library: LibrarySummary, componentId: string) {
  return run(`${library.projectId}:${componentId}`, async () => {
    const project = useEditor.getState().project!;
    const hash = library.components.find((c) => c.id === componentId)?.hash;
    let local = project.components.find((c) => c.source?.projectId === library.projectId && c.source.componentId === componentId);
    if (!local || local.source!.hash !== hash) {
      const ids = apply(`Bibliothèque ${library.name}`, await fetchImport(library.projectId, [componentId]));
      local = useEditor.getState().project!.components.find((c) => c.id === ids.get(componentId));
    }
    if (!local) return;
    const fragment = fragmentForPayload(useEditor.getState().project!, { kind: "custom", componentId: local.id });
    if (fragment) insertFragmentAt(fragment, local.name);
  });
}

/** Bring every outdated component of a library up to date (instances are rebuilt, their contents kept). */
export function updateLibrary(library: LibrarySummary) {
  return run(library.projectId, async () => {
    const project = useEditor.getState().project!;
    const outdated = outdatedLibraryComponents(project, libraryHashes([library])).filter((c) => library.components.some((x) => x.id === c.source!.componentId));
    if (!outdated.length) return;
    apply(`Mise à jour de ${library.name}`, await fetchImport(library.projectId, outdated.map((c) => c.source!.componentId)));
    useEditor.getState().notify(`${outdated.length} composant${outdated.length > 1 ? "s" : ""} mis à jour depuis « ${library.name} »`, "ok");
  });
}
