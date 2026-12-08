"use client";
import { PAGE_PRESETS, addPage, applyPagePreset, normalizePath } from "@studioflow/core";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextInput } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { PageThumb } from "../left/thumbs";
import { useEditor } from "../store";

/** Create a page in one step: a name, a route and a starting layout. */
export function NewPageDialog() {
  const open = useEditor((s) => s.newPageOpen);
  const count = useEditor((s) => s.project?.pages.length ?? 0);
  const [name, setName] = useState("");
  const [preset, setPreset] = useState("blank");
  useEffect(() => {
    if (open) {
      setName("");
      setPreset("blank");
    }
  }, [open]);
  const close = () => useEditor.getState().set("newPageOpen", false);
  const label = name.trim() || PAGE_PRESETS.find((p) => p.id === preset && p.id !== "blank")?.label || `Page ${count + 1}`;

  const create = () => {
    const s = useEditor.getState();
    let id = "";
    s.commit("Nouvelle page", (p) => {
      const page = addPage(p, label);
      page.seo.title = label;
      applyPagePreset(page, preset);
      id = page.id;
    });
    if (id) {
      s.setPage(id);
      s.notify(`Page « ${label} » créée`, "ok");
    }
    close();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()} title="Nouvelle page" description="Choisissez un point de départ : tout reste modifiable ensuite." className="w-[min(720px,calc(100vw-32px))]">
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); create(); }}>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium">Nom de la page</span>
          <TextInput autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={label} maxLength={80} data-testid="new-page-name" onKeyDown={(e) => e.stopPropagation()} className="h-9 text-sm" />
          <span className="font-mono text-2xs text-muted">Adresse : {normalizePath(label) === "/" ? "/page" : normalizePath(label)}</span>
        </label>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup" aria-label="Modèle de page">
          {PAGE_PRESETS.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={preset === p.id} data-testid={`preset-${p.id}`} onClick={() => setPreset(p.id)}
              className={cn("group flex flex-col overflow-hidden rounded-xl border bg-panel text-left transition-all hover:border-accent/60 hover:shadow-md", preset === p.id ? "border-accent ring-2 ring-accent/20" : "border-line")}>
              <PageThumb blocks={p.blocks} className="aspect-[4/3] w-full border-b border-line" />
              <span className="px-2.5 pt-2 text-xs font-medium">{p.label}</span>
              <span className="px-2.5 pb-2.5 text-2xs leading-snug text-muted">{p.description}</span>
            </button>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close}>Annuler</Button>
          <Button variant="primary" type="submit" data-testid="create-page">Créer la page</Button>
        </div>
      </form>
    </Dialog>
  );
}
