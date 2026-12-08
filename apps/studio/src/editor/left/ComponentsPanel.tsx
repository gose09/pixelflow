"use client";
import { TEMPLATES, countInstances, instanceRootOf, type TemplateCategory } from "@studioflow/core";
import {
  Columns3, Component, Film, Grid3x3, Heading, Image as ImageIcon, LayoutPanelTop, Link2, Minus, MoveVertical, Pilcrow, Rows3,
  Library, Loader2, RefreshCw, Search, Shapes, Square, SquareMousePointer, Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { TextInput } from "@/components/ui/field";
import { deleteComponent, fragmentForPayload, insertFragmentAt, makeComponent } from "../actions";
import { beginDrag } from "../canvas/dnd";
import { insertLibraryComponent, libraryHashes, updateLibrary, useLibraries } from "../libraries/libraries";
import { currentPage, useEditor } from "../store";
import { BlockThumb, hasThumb } from "./thumbs";

const TILE_ICONS: Record<string, typeof Square> = {
  section: LayoutPanelTop, container: Square, "flex-row": Columns3, "flex-col": Rows3, grid: Grid3x3,
  heading: Heading, paragraph: Pilcrow, button: SquareMousePointer, link: Link2, image: ImageIcon, video: Film,
  icon: Shapes, divider: Minus, spacer: MoveVertical,
};

const CATEGORY_LABEL: Record<TemplateCategory, string> = {
  basic: "Éléments", layout: "Structure", navigation: "Navigation", hero: "Sections hero", content: "Contenu",
  commerce: "Commerce", forms: "Formulaires", footer: "Pied de page",
};
const ORDER: TemplateCategory[] = ["layout", "basic", "navigation", "hero", "content", "commerce", "forms", "footer"];

export function ComponentsPanel() {
  const [q, setQ] = useState("");
  const custom = useEditor((s) => s.project?.components ?? []);
  const project = useEditor((s) => s.project);
  const match = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const insert = (payload: Parameters<typeof fragmentForPayload>[1], label: string) => {
    const project = useEditor.getState().project;
    const fragment = project && fragmentForPayload(project, payload);
    if (fragment) insertFragmentAt(fragment, label);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="add-panel">
      <div className="border-b border-line px-4 pb-3 pt-3.5">
        <p className="text-sm font-semibold">Ajouter</p>
        <p className="mt-0.5 text-2xs text-muted">Cliquez pour insérer après la sélection, ou glissez sur la page.</p>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un bloc" className="h-8 pl-8" aria-label="Rechercher un composant" onKeyDown={(e) => e.stopPropagation()} />
        </div>
      </div>
      <div className="flex-1 overflow-auto px-3 pb-4">
        <SaveAsComponent />
        {custom.filter((c) => match(c.name)).length > 0 && (
          <Group title="Mes composants">
            {custom.filter((c) => match(c.name)).map((c) => {
              const uses = project ? countInstances(project, c.id) : 0;
              return (
                <Item key={c.id} testId={`component-${c.id}`} label={c.name}
                  icon={<Component className="size-3.5 shrink-0 text-component" />}
                  description={`${uses} copie${uses > 1 ? "s" : ""} liée${uses > 1 ? "s" : ""}${c.variants.length ? ` · ${c.variants.length} variante${c.variants.length > 1 ? "s" : ""}` : ""}${c.source ? " · bibliothèque" : ""}`}
                  onPointerDown={(e) => beginDrag(e, { kind: "custom", componentId: c.id, label: c.name })}
                  onClick={() => insert({ kind: "custom", componentId: c.id }, c.name)}
                  extra={
                    <button type="button" aria-label={`Supprimer ${c.name}`} title="Supprimer le composant (les copies deviennent indépendantes)"
                      className="rounded p-1 text-muted opacity-0 hover:text-danger group-hover:opacity-100"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => { e.stopPropagation(); deleteComponent(c.id); }}>
                      <Trash2 className="size-3" />
                    </button>
                  } />
              );
            })}
          </Group>
        )}
        <Libraries match={match} />
        {ORDER.map((cat) => {
          const items = TEMPLATES.filter((t) => t.category === cat && (match(t.label) || match(t.description) || match(t.variant ?? "")));
          if (!items.length) return null;
          const tiles = cat === "layout" || cat === "basic";
          return (
            <Group key={cat} title={CATEGORY_LABEL[cat]} cols={tiles ? 3 : 2}>
              {items.map((t) => {
                const label = t.variant ? `${t.label} · ${t.variant}` : t.label;
                const props = {
                  testId: `tpl-${t.id}`,
                  title: t.description,
                  onPointerDown: (e: React.PointerEvent) => beginDrag(e, { kind: "template", templateId: t.id, label }),
                  onClick: () => insert({ kind: "template", templateId: t.id }, label),
                };
                if (tiles) {
                  const Icon = TILE_ICONS[t.id] ?? Square;
                  return (
                    <Card key={t.id} {...props}>
                      <span className="flex h-12 items-center justify-center rounded-md bg-panel-2 text-fg-2 group-hover:bg-accent-soft group-hover:text-accent"><Icon className="size-[18px]" strokeWidth={1.6} /></span>
                      <span className="truncate pt-1.5 text-center text-2xs font-medium">{t.label}</span>
                    </Card>
                  );
                }
                return (
                  <Card key={t.id} {...props}>
                    {hasThumb(t.id) && <BlockThumb id={t.id} className="aspect-[5/3] w-full rounded-md border border-line" />}
                    <span className="truncate pt-1.5 text-2xs font-medium">{t.label}</span>
                    {t.variant && <span className="truncate text-[10px] text-muted">{t.variant}</span>}
                  </Card>
                );
              })}
            </Group>
          );
        })}
      </div>
    </div>
  );
}

/** Components shared by other projects (projects marked as libraries in their settings). */
function Libraries({ match }: { match: (s: string) => boolean }) {
  const projectId = useEditor((s) => s.project?.id);
  const components = useEditor((s) => s.project?.components);
  const libraries = useLibraries((s) => s.libraries);
  const busy = useLibraries((s) => s.busy);
  useEffect(() => {
    if (!projectId) return;
    const load = () => void useLibraries.getState().load(projectId);
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [projectId]);
  if (!libraries?.length) return null;
  const hashes = libraryHashes(libraries);
  return (
    <>
      {libraries.map((lib) => {
        const items = lib.components.filter((c) => match(c.name) || match(lib.name));
        if (!items.length) return null;
        const outdated = (components ?? []).filter((c) => c.source?.projectId === lib.projectId && hashes.has(`${lib.projectId}:${c.source.componentId}`) && hashes.get(`${lib.projectId}:${c.source.componentId}`) !== c.source.hash).length;
        return (
          <Group key={lib.projectId} title={<span className="flex items-center gap-1.5"><Library className="size-3.5 text-component" /> {lib.name}</span>}
            action={outdated > 0 ? (
              <Button size="sm" variant="primary" className="h-5 px-1.5 text-[10px]" disabled={busy !== null} data-testid={`library-update-${lib.projectId}`}
                title="Applique les modifications de la bibliothèque à ce projet (les textes et images de chaque copie sont conservés)"
                onClick={() => void updateLibrary(lib)}>
                {busy === lib.projectId ? <Loader2 className="size-2.5 animate-spin" /> : <RefreshCw className="size-2.5" />} Mettre à jour ({outdated})
              </Button>
            ) : undefined}>
            {items.map((c) => {
              const key = `${lib.projectId}:${c.id}`;
              const used = components?.some((x) => x.source?.projectId === lib.projectId && x.source.componentId === c.id);
              return (
                <Item key={c.id} testId={`library-component-${c.id}`} label={c.name}
                  icon={busy === key ? <Loader2 className="size-3.5 shrink-0 animate-spin text-component" /> : <Component className="size-3.5 shrink-0 text-component" />}
                  description={`${used ? "Utilisé dans ce projet" : "Cliquer pour l'ajouter"}${c.variants ? ` · ${c.variants} variante${c.variants > 1 ? "s" : ""}` : ""}`}
                  onPointerDown={() => {}}
                  onClick={() => { if (busy === null) void insertLibraryComponent(lib, c.id); }} />
              );
            })}
          </Group>
        );
      })}
    </>
  );
}

function Group({ title, children, cols = 1, action }: { title: React.ReactNode; children: React.ReactNode; cols?: 1 | 2 | 3; action?: React.ReactNode }) {
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-2 pb-2"><p className="text-xs font-semibold text-fg">{title}</p>{action}</div>
      <div className={cn("grid gap-2", cols === 2 && "grid-cols-2", cols === 3 && "grid-cols-3")}>{children}</div>
    </div>
  );
}

function Card({ children, testId, title, onPointerDown, onClick }: {
  children: React.ReactNode; testId?: string; title: string; onPointerDown: (e: React.PointerEvent) => void; onClick: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      data-testid={testId}
      title={title}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onKeyDown={(e) => e.key === "Enter" && onClick()}
      className="group flex min-w-0 cursor-grab select-none flex-col rounded-lg border border-line bg-panel p-1.5 transition-all hover:-translate-y-px hover:border-accent/50 hover:shadow-md active:cursor-grabbing"
    >
      {children}
    </div>
  );
}

function Item({ label, description, onPointerDown, onClick, extra, testId, icon }: {
  label: string; description: string; onPointerDown: (e: React.PointerEvent) => void; onClick: () => void; extra?: React.ReactNode; testId?: string; icon?: React.ReactNode;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      data-testid={testId}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onKeyDown={(e) => e.key === "Enter" && onClick()}
      title="Glissez sur le canvas ou les calques, ou cliquez pour insérer"
      className="group flex cursor-grab select-none items-center gap-2 rounded-md border border-transparent px-2 py-1.5 hover:border-line hover:bg-panel-2 active:cursor-grabbing"
    >
      {icon}
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-fg">{label}</p>
        <p className="truncate text-2xs text-muted">{description}</p>
      </div>
      {extra}
    </div>
  );
}

/** Turn the selected element into a linked, reusable component. */
function SaveAsComponent() {
  const selection = useEditor((s) => s.selection);
  const page = useEditor((s) => currentPage(s));
  const [naming, setNamingState] = useState<string | null>(null);
  const requested = useEditor((s) => s.namingComponent);
  const id = selection.length === 1 ? selection[0] : undefined;
  const setNaming = (v: string | null) => {
    setNamingState(v);
    if (v === null && useEditor.getState().namingComponent) useEditor.getState().set("namingComponent", false);
  };
  // Opened from the selection toolbar.
  useEffect(() => {
    if (requested && naming === null && page && id) setNamingState(page.nodes[id]?.name ?? "");
  }, [requested, naming, page, id]);
  if (!page || !id || id === page.rootId) return null;
  if (instanceRootOf(page.nodes, id)) return null;
  const node = page.nodes[id];
  const submit = () => {
    const name = naming?.trim();
    if (name && makeComponent(name)) setNaming(null);
  };
  if (naming !== null) {
    return (
      <form className="mt-3 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <TextInput autoFocus value={naming} onChange={(e) => setNaming(e.target.value)} placeholder="Nom du composant" aria-label="Nom du composant"
          data-testid="component-name" className="h-8" onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") setNaming(null); }} />
        <Button type="submit" size="sm" variant="primary" data-testid="create-component" disabled={!naming.trim()}>Créer</Button>
      </form>
    );
  }
  return (
    <Button variant="outline" size="sm" className="mt-3 w-full" data-testid="make-component" onClick={() => setNaming(node?.name ?? "")}>
      <Component className="size-3" /> Créer un composant à partir de la sélection
    </Button>
  );
}
