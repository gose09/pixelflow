"use client";
import { addPage, duplicatePage, removePage, renamePage, setHomePage, setPagePath } from "@studioflow/core";
import { Copy, FileText, Home, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CommitInput, Row } from "@/components/ui/field";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { currentPage, useEditor } from "../store";

export function PagesPanel() {
  const project = useEditor((s) => s.project);
  const pageId = useEditor((s) => s.pageId);
  const page = useEditor((s) => currentPage(s));
  if (!project || !page) return null;
  const s = useEditor.getState;

  const create = () => {
    const name = window.prompt("Nom de la page", "Nouvelle page")?.trim();
    if (!name) return;
    let id = "";
    s().commit("Add page", (p) => { id = addPage(p, name).id; });
    if (id) s().setPage(id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-2xs font-semibold uppercase tracking-wider text-muted">{project.pages.length} page{project.pages.length > 1 ? "s" : ""}</span>
        <Button size="sm" variant="subtle" onClick={create} data-testid="add-page"><Plus className="size-3" /> Ajouter</Button>
      </div>
      <div className="grid gap-0.5 px-2">
        {project.pages.map((p) => (
          <div key={p.id}
            className={cn("group flex h-8 cursor-default items-center gap-2 rounded-md px-2 text-xs", p.id === pageId ? "bg-accent-soft text-fg" : "text-fg-2 hover:bg-panel-2")}
            onClick={() => s().setPage(p.id)}>
            {p.isHome ? <Home className="size-3.5 text-accent-2" /> : <FileText className="size-3.5 text-muted" />}
            <span className="flex-1 truncate">{p.name}</span>
            <span className="font-mono text-2xs text-muted">{p.path}</span>
            <Menu>
              <MenuTrigger asChild>
                <button type="button" aria-label={`Actions de la page ${p.name}`} onClick={(e) => e.stopPropagation()} className="rounded p-0.5 text-muted opacity-0 hover:text-fg group-hover:opacity-100 data-[state=open]:opacity-100">
                  <MoreHorizontal className="size-3.5" />
                </button>
              </MenuTrigger>
              <MenuContent align="end">
                <MenuItem onSelect={() => { const n = window.prompt("Renommer la page", p.name); if (n) s().commit("Rename page", (pr) => renamePage(pr, p.id, n)); }}>Renommer</MenuItem>
                <MenuItem disabled={p.isHome} onSelect={() => s().commit("Set home page", (pr) => setHomePage(pr, p.id))}><Home className="size-3" /> Définir comme accueil</MenuItem>
                <MenuItem onSelect={() => { let id = ""; s().commit("Duplicate page", (pr) => { id = duplicatePage(pr, p.id).id; }); if (id) s().setPage(id); }}><Copy className="size-3" /> Dupliquer</MenuItem>
                <MenuSeparator />
                <MenuItem danger disabled={project.pages.length <= 1}
                  onSelect={() => window.confirm(`Supprimer la page « ${p.name} » ?`) && s().commit("Delete page", (pr) => removePage(pr, p.id))}>
                  <Trash2 className="size-3" /> Supprimer
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        ))}
      </div>
      <div className="mt-3 flex-1 overflow-auto border-t border-line p-3">
        <p className="mb-2 text-2xs font-semibold uppercase tracking-wider text-muted">Réglages de la page · {page.name}</p>
        <div className="flex flex-col gap-1.5">
          <Row label="Nom"><CommitInput value={page.name} onCommit={(v) => v && s().commit("Rename page", (p) => renamePage(p, page.id, v))} ariaLabel="Nom de la page" className="flex-1" /></Row>
          <Row label="Route">
            {page.isHome ? <span className="font-mono text-2xs text-muted">/ (accueil)</span> : (
              <CommitInput value={page.path} onCommit={(v) => v && s().commit("Change route", (p) => setPagePath(p, page.id, v))} ariaLabel="Route" className="flex-1 [&_input]:font-mono" />
            )}
          </Row>
          <p className="mt-2 text-2xs font-semibold uppercase tracking-wider text-muted">SEO</p>
          <SeoField label="Titre" k="title" max={200} />
          <SeoField label="Description" k="description" max={500} multiline />
          <p className="mt-2 text-2xs font-semibold uppercase tracking-wider text-muted">Open Graph</p>
          <SeoField label="Titre OG" k="ogTitle" max={200} />
          <SeoField label="OG desc." k="ogDescription" max={500} multiline />
          <SeoField label="OG image" k="ogImage" max={500} placeholder="/assets/cover.png ou https://…" />
          <SeoPreview />
        </div>
      </div>
    </div>
  );
}

function SeoField({ label, k, max, multiline, placeholder }: { label: string; k: "title" | "description" | "ogTitle" | "ogDescription" | "ogImage"; max: number; multiline?: boolean; placeholder?: string }) {
  const page = useEditor((s) => currentPage(s))!;
  const set = (v: string | undefined) =>
    useEditor.getState().commit(`SEO ${k}`, (_p, pg) => {
      const value = (v ?? "").slice(0, max);
      if (k === "title" || k === "description") pg.seo[k] = value;
      else if (value) pg.seo[k] = value;
      else delete pg.seo[k];
    });
  if (multiline) {
    return (
      <Row label={label}>
        <textarea key={`${page.id}:${page.seo[k]}`} defaultValue={page.seo[k] ?? ""} maxLength={max} rows={2} aria-label={label}
          onKeyDown={(e) => e.stopPropagation()}
          onBlur={(e) => e.target.value !== (page.seo[k] ?? "") && set(e.target.value)}
          className="w-full resize-y rounded-md border border-transparent bg-panel-3 px-1.5 py-1 text-2xs outline-none hover:border-line-strong focus:border-accent" />
      </Row>
    );
  }
  return <Row label={label}><CommitInput value={page.seo[k]} onCommit={set} placeholder={placeholder} ariaLabel={label} className="flex-1" /></Row>;
}

function SeoPreview() {
  const page = useEditor((s) => currentPage(s))!;
  const desc = page.seo.description;
  return (
    <div className="mt-2 rounded-lg border border-line bg-panel-2 p-2.5">
      <p className="text-[10px] text-muted">Aperçu dans les moteurs de recherche</p>
      <p className="mt-1 truncate text-xs text-[#8ab4f8]">{page.seo.title || page.name}</p>
      <p className="font-mono text-[10px] text-ok/80">example.com{page.path === "/" ? "" : page.path}</p>
      <p className="mt-0.5 line-clamp-2 text-2xs text-fg-2">{desc || <span className="text-warn">Aucune meta description</span>}</p>
      {(desc.length > 160 || (page.seo.title || page.name).length > 60) && <p className="mt-1 text-[10px] text-warn">Recommandé : titre ≤ 60 et description ≤ 160 caractères.</p>}
    </div>
  );
}
