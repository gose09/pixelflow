"use client";
import { loadProject } from "@studioflow/core";
import { useEffect } from "react";
import { useEditor } from "../store";

const INTERVAL_MS = 2500;

/**
 * Live reload of changes saved by another process — typically Claude Code
 * editing the site through the MCP server. Only applied when the editor has no
 * unsaved work (otherwise the autosave reports a conflict as before), and
 * pushed on the undo stack so the change can be reverted.
 */
export function useExternalChanges(projectId: string) {
  useEffect(() => {
    let stopped = false;
    let busy = false;
    const tick = async () => {
      const s = useEditor.getState();
      if (busy || document.visibilityState !== "visible" || !s.project || s.project.id !== projectId || s.save.status !== "saved" || s.drag) return;
      busy = true;
      try {
        const meta = await fetch(`/api/projects/${projectId}?meta=1`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
        const known = useEditor.getState().serverUpdatedAt;
        if (stopped || !meta?.updatedAt || !known || meta.updatedAt <= known) return;
        const data = await fetch(`/api/projects/${projectId}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
        const now = useEditor.getState();
        if (stopped || !data || now.save.status !== "saved") return;
        now.adoptExternal(loadProject(data));
        now.notify("Le site a été modifié par Claude Code — Ctrl+Z pour annuler", "ok");
      } catch {
        /* offline: try again later */
      } finally {
        busy = false;
      }
    };
    const t = setInterval(() => void tick(), INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [projectId]);
}
