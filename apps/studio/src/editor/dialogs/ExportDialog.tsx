"use client";
import { AlertTriangle, Braces, FileArchive, Loader2 } from "lucide-react";
import { TARGETS, targetInfo } from "@studioflow/core";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { loadCodeTarget, useCodeTarget } from "../code/target";
import { useEditor } from "../store";

const ZIP_NOTES: Record<string, string> = {
  "react-tailwind": "Composants, fichiers, SEO, README et CLAUDE.md. Lancez npm install puis npm run dev.",
  "react-css": "Un fichier .module.css par page. Lancez npm install puis npm run dev.",
  "html-tailwind": "Ouvrez index.html, sans installation.",
  "html-css": "Ouvrez index.html : aucune dépendance.",
  vue: "Lancez npm install puis npm run dev.",
  svelte: "Site statique pré-rendu. Lancez npm install puis npm run dev.",
  astro: "Site statique. Lancez npm install puis npm run dev.",
  solid: "Application Vite + SolidJS. Lancez npm install puis npm run dev.",
  angular: "Application Angular (composants liés écrits dans chaque page). Lancez npm install puis npm start.",
};

export function ExportDialog({ open, onOpenChange, flush }: { open: boolean; onOpenChange: (o: boolean) => void; flush: () => Promise<void> }) {
  const project = useEditor((s) => s.project);
  const [report, setReport] = useState<{ files: string[]; warnings: string[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const target = useCodeTarget((s) => s.target);
  useEffect(loadCodeTarget, []);

  useEffect(() => {
    if (!open || !project) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      await flush();
      const res = await fetch(`/api/projects/${project.id}/export?format=report&target=${target}`);
      const data = await res.json();
      if (!cancelled) {
        setReport(res.ok ? data : { files: [], warnings: [data.error ?? "Échec de l'export"] });
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, target]);

  if (!project) return null;
  const download = async (format: "zip" | "json") => {
    await flush();
    window.location.href = `/api/projects/${project.id}/export?format=${format}&target=${target}`;
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Exporter le projet" description="Le projet est enregistré avant chaque export.">
      <p className="mb-1.5 text-2xs font-semibold uppercase tracking-wider text-muted">Langage</p>
      <div className="mb-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label="Langage de l'export">
        {TARGETS.map((t) => (
          <button key={t.id} type="button" role="radio" aria-checked={t.id === target} title={t.description}
            onClick={() => useCodeTarget.getState().setTarget(t.id)} data-testid={`export-target-${t.id}`}
            className={cn("rounded-lg border px-2.5 py-2 text-left text-xs font-medium",
              t.id === target ? "border-accent bg-accent/5 text-fg" : "border-line bg-panel-2 text-fg-2 hover:border-fg-2/40")}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => download("zip")} className="flex flex-col items-start gap-2 rounded-lg border border-line bg-panel-2 p-4 text-left hover:border-accent" data-testid="export-zip">
          <FileArchive className="size-5 text-accent-2" />
          <span className="text-sm font-medium">{targetInfo(target).label} (.zip)</span>
          <span className="text-2xs text-muted">{targetInfo(target).description}. {ZIP_NOTES[target]}</span>
        </button>
        <button type="button" onClick={() => download("json")} className="flex flex-col items-start gap-2 rounded-lg border border-line bg-panel-2 p-4 text-left hover:border-accent" data-testid="export-json">
          <Braces className="size-5 text-accent-2" />
          <span className="text-sm font-medium">Document de design (.json)</span>
          <span className="text-2xs text-muted">Format StudioFlow versionné (pages, arbres, styles, tailles d'écran, animations, fichiers). Ré-importable depuis l'accueil.</span>
        </button>
      </div>
      <div className="mt-4">
        <p className="mb-1.5 text-2xs font-semibold uppercase tracking-wider text-muted">Fichiers du ZIP</p>
        {loading ? (
          <p className="flex items-center gap-2 text-2xs text-muted"><Loader2 className="size-3 animate-spin" /> Préparation…</p>
        ) : (
          <>
            {report?.warnings.map((w) => (
              <p key={w} className="mb-1 flex items-start gap-1.5 text-2xs text-warn"><AlertTriangle className="mt-0.5 size-3 shrink-0" />{w}</p>
            ))}
            <pre className="max-h-48 overflow-auto rounded-md bg-panel-2 p-2 font-mono text-2xs text-fg-2">{report?.files.join("\n")}</pre>
          </>
        )}
      </div>
      <div className="mt-3 flex justify-end"><Button variant="ghost" onClick={() => onOpenChange(false)}>Fermer</Button></div>
    </Dialog>
  );
}
