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
    const res = await fetch(`/api/projects/${project.id}/versions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label: label || "Version" }) });
    if (res.ok) { setLabel(""); void load(); useEditor.getState().notify("Version enregistrée", "ok"); }
  };
  const restore = async (v: Version) => {
    if (!window.confirm(`Restaurer « ${v.label} » ? L'état actuel reste dans l'historique d'annulation.`)) return;
    const res = await fetch(`/api/projects/${project.id}/versions/${v.id}`);
    if (!res.ok) return useEditor.getState().notify("Impossible de charger la version", "error");
    const snapshot = (await res.json()) as Project;
    useEditor.getState().replaceProject({ ...snapshot, updatedAt: project.updatedAt });
    onOpenChange(false);
    useEditor.getState().notify(`« ${v.label} » restaurée`, "ok");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Historique des versions" description="Instantanés nommés du projet entier. L'enregistrement automatique garde le dernier état ; l'annulation couvre la session en cours.">
      <div className="flex gap-2">
        <TextInput placeholder="Nom de la version (ex. Avant la refonte)" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Nom de la version" onKeyDown={(e) => e.key === "Enter" && create()} />
        <Button variant="primary" onClick={create}>Enregistrer la version</Button>
      </div>
      <div className="mt-4 grid gap-1">
        {versions === null ? <Loader2 className="size-4 animate-spin text-muted" /> : versions.length === 0 ? (
          <p className="text-2xs text-muted">Aucune version enregistrée.</p>
        ) : versions.map((v) => (
          <div key={v.id} className="flex items-center gap-3 rounded-md border border-line px-3 py-2">
            <History className="size-3.5 text-muted" />
            <div className="flex-1"><p className="text-xs">{v.label}</p><p className="text-2xs text-muted">{new Date(v.createdAt).toLocaleString("fr-FR")}</p></div>
            <Button size="sm" variant="outline" onClick={() => restore(v)}>Restaurer</Button>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
