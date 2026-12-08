"use client";
import { TEMPLATES, extractFragment, newId, type TemplateCategory } from "@studioflow/core";
import {
  Bookmark, Columns3, Film, Grid3x3, Heading, Image as ImageIcon, LayoutPanelTop, Link2, Minus, MoveVertical, Pilcrow, Rows3,
  Search, Shapes, Square, SquareMousePointer, Trash2,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { TextInput } from "@/components/ui/field";
import { fragmentForPayload, insertFragmentAt } from "../actions";
import { beginDrag } from "../canvas/dnd";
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
            {custom.filter((c) => match(c.name)).map((c) => (
              <Item key={c.id} label={c.name} description={c.category || "Personnalisé"}
                onPointerDown={(e) => beginDrag(e, { kind: "custom", componentId: c.id, label: c.name })}
                onClick={() => insert({ kind: "custom", componentId: c.id }, c.name)}
                extra={
                  <button type="button" aria-label={`Supprimer ${c.name}`} className="rounded p-1 text-muted opacity-0 hover:text-danger group-hover:opacity-100"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => { e.stopPropagation(); useEditor.getState().commit("Delete component", (p) => { p.components = p.components.filter((x) => x.id !== c.id); }); }}>
                    <Trash2 className="size-3" />
                  </button>
                } />
            ))}
          </Group>
        )}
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

function Group({ title, children, cols = 1 }: { title: string; children: React.ReactNode; cols?: 1 | 2 | 3 }) {
  return (
    <div className="mt-4">
      <p className="pb-2 text-xs font-semibold text-fg">{title}</p>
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

function Item({ label, description, onPointerDown, onClick, extra, testId }: {
  label: string; description: string; onPointerDown: (e: React.PointerEvent) => void; onClick: () => void; extra?: React.ReactNode; testId?: string;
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
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-fg">{label}</p>
        <p className="truncate text-2xs text-muted">{description}</p>
      </div>
      {extra}
    </div>
  );
}

/** Save the selected element as a reusable custom component. */
function SaveAsComponent() {
  const selection = useEditor((s) => s.selection);
  const page = useEditor((s) => currentPage(s));
  const id = selection.length === 1 ? selection[0] : undefined;
  if (!page || !id || id === page.rootId) return null;
  const node = page.nodes[id];
  const save = () => {
    const name = window.prompt("Nom du composant", node?.name ?? "Mon composant")?.trim();
    if (!name) return;
    const frag = extractFragment(page, id);
    useEditor.getState().commit("Save component", (p) => {
      p.components.push({ id: newId("cmp_"), name: name.slice(0, 80), category: "Personnalisé", rootId: frag.rootId, nodes: frag.nodes, createdAt: new Date().toISOString() });
    });
    useEditor.getState().notify(`« ${name} » ajouté à Mes composants`, "ok");
  };
  return (
    <Button variant="outline" size="sm" className="mt-3 w-full" onClick={save}>
      <Bookmark className="size-3" /> Enregistrer la sélection comme composant
    </Button>
  );
}
