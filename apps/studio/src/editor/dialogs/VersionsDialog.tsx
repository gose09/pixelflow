"use client";
import type { Project } from "@studioflow/core";
import { History, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextInput } from "@/components/ui/field";
import { useEditor } from "../store";

interface Version { id: string; label: string; createdAt: string }

export function VersionsDialog({ open, onOpenChange, flush }: { open: boolean; onOpenChange: (o: boolean) => void; flush: () => Promise<void> }) {
  const project = useEditor((s) => s.project);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [label, setLabel] = useState("");
  const id = project?.id;

  const load = useCallback(async () => {
    if (!id) return;
    const res = await fetch(`/api/projects/${id}/versions`);
    setVersions(res.ok ? await res.json() : []);
  }, [id]);
  useEffect(() => { if (open) void load(); }, [open, load]);
  if (!project) return null;

  const create = async () => {
    await flush();
    const res = await fetch(`/api/projects/${project.id}/versions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label: label || "Snapshot" }) });
    if (res.ok) { setLabel(""); void load(); useEditor.getState().notify("Version saved", "ok"); }
  };
  const restore = async (v: Version) => {
    if (!window.confirm(`Restore "${v.label}"? The current state stays in undo history.`)) return;
    const res = await fetch(`/api/projects/${project.id}/versions/${v.id}`);
    if (!res.ok) return useEditor.getState().notify("Could not load version", "error");
    const snapshot = (await res.json()) as Project;
    useEditor.getState().replaceProject({ ...snapshot, updatedAt: project.updatedAt });
    onOpenChange(false);
    useEditor.getState().notify(`Restored "${v.label}"`, "ok");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Version history" description="Named snapshots of the whole project. Autosave keeps the latest state; undo history covers the current session.">
      <div className="flex gap-2">
        <TextInput placeholder="Version name (e.g. Before redesign)" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Version name" onKeyDown={(e) => e.key === "Enter" && create()} />
        <Button variant="primary" onClick={create}>Save version</Button>
      </div>
      <div className="mt-4 grid gap-1">
        {versions === null ? <Loader2 className="size-4 animate-spin text-muted" /> : versions.length === 0 ? (
          <p className="text-2xs text-muted">No saved versions yet.</p>
        ) : versions.map((v) => (
          <div key={v.id} className="flex items-center gap-3 rounded-md border border-line px-3 py-2">
            <History className="size-3.5 text-muted" />
            <div className="flex-1"><p className="text-xs">{v.label}</p><p className="text-2xs text-muted">{new Date(v.createdAt).toLocaleString()}</p></div>
            <Button size="sm" variant="outline" onClick={() => restore(v)}>Restore</Button>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
