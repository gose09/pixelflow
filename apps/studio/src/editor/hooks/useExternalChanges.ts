"use client";
import { loadProject } from "@studioflow/core";
import { useEffect } from "react";
import { useEditor } from "../store";

const INTERVAL_MS = 2500;

let busy = false;

/**
 * Reload changes saved elsewhere — Claude Code (MCP server) or another person.
 * Only applied when the editor has no unsaved work (otherwise the autosave
 * reports a conflict as before), and pushed on the undo stack.
 * `pushed` = triggered by a live "saved" event (another editor).
 */
export async function checkExternalChanges(projectId: string, pushed = false): Promise<void> {
  const s = useEditor.getState();
  if (busy || (!pushed && document.visibilityState !== "visible") || !s.project || s.project.id !== projectId || s.save.status !== "saved" || s.drag) return;
  busy = true;
  try {
    const meta = await fetch(`/api/projects/${projectId}?meta=1`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
    const known = useEditor.getState().serverUpdatedAt;
    if (!meta?.updatedAt || !known || meta.updatedAt <= known) return;
    const data = await fetch(`/api/projects/${projectId}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
    const now = useEditor.getState();
    if (!data || now.save.status !== "saved" || now.project?.id !== projectId) return;
    now.adoptExternal(loadProject(data));
    if (!pushed) now.notify("Le site a été modifié par Claude Code — Ctrl+Z pour annuler", "ok");
  } catch {
    /* offline: try again later */
  } finally {
    busy = false;
  }
}

export function useExternalChanges(projectId: string) {
  useEffect(() => {
    const t = setInterval(() => void checkExternalChanges(projectId), INTERVAL_MS);
    return () => clearInterval(t);
  }, [projectId]);
}
