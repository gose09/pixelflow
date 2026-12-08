"use client";
import { usePresence } from "../presence/presence";
import { useEffect, useRef } from "react";
import { useEditor } from "../store";

const DEBOUNCE_MS = 800;

/** Debounced autosave with optimistic concurrency (409 => conflict state, never silent overwrite). */
export function useAutosave() {
  const project = useEditor((s) => s.project);
  const status = useEditor((s) => s.save.status);
  const saving = useRef(false);
  const queued = useRef(false);

  useEffect(() => {
    if (!project || status !== "dirty") return;
    const t = setTimeout(() => void flush(), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [project, status]);

  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      const st = useEditor.getState().save.status;
      if (st === "dirty" || st === "saving") e.preventDefault();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, []);

  async function flush() {
    if (saving.current) {
      queued.current = true;
      return;
    }
    const s = useEditor.getState();
    if (!s.project) return;
    const snapshot = s.project;
    saving.current = true;
    s.set("save", { ...s.save, status: "saving" });
    try {
      const res = await fetch(`/api/projects/${snapshot.id}`, {
        method: "PUT",
        // Lets the server tell the other editors (not this one) to reload.
        headers: { "Content-Type": "application/json", "x-sf-client": usePresence.getState().clientId },
        body: JSON.stringify({ project: snapshot, expectedUpdatedAt: s.serverUpdatedAt }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        useEditor.getState().set("save", { status: "conflict", error: "Ce projet a été modifié dans un autre onglet ou processus." });
        return;
      }
      if (!res.ok) throw new Error(data.issues?.join(", ") || data.error || `HTTP ${res.status}`);
      const after = useEditor.getState();
      useEditor.setState({
        serverUpdatedAt: data.updatedAt,
        save: { status: after.project === snapshot ? "saved" : "dirty", savedAt: data.updatedAt },
      });
    } catch (e) {
      useEditor.getState().set("save", { status: "error", error: e instanceof Error ? e.message : String(e) });
    } finally {
      saving.current = false;
      if (queued.current) {
        queued.current = false;
        if (useEditor.getState().save.status === "dirty") void flush();
      }
    }
  }

  return { flush };
}
