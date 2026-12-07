"use client";
import { TEMPLATES, extractFragment, newId, type TemplateCategory } from "@studioflow/core";
import { Bookmark, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { fragmentForPayload, insertFragmentAt } from "../actions";
import { beginDrag } from "../canvas/dnd";
import { currentPage, useEditor } from "../store";

const CATEGORY_LABEL: Record<TemplateCategory, string> = {
  basic: "Éléments de base", layout: "Mise en page", navigation: "Navigation", hero: "Sections hero", content: "Contenu",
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
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative p-2">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-3 -translate-y-1/2 text-muted" />
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un composant" className="pl-6" aria-label="Rechercher un composant" onKeyDown={(e) => e.stopPropagation()} />
      </div>
      <div className="flex-1 overflow-auto px-2 pb-3">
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
          return (
            <Group key={cat} title={CATEGORY_LABEL[cat]}>
              {items.map((t) => {
                const label = t.variant ? `${t.label} · ${t.variant}` : t.label;
                return (
                  <Item key={t.id} label={label} description={t.description} testId={`tpl-${t.id}`}
                    onPointerDown={(e) => beginDrag(e, { kind: "template", templateId: t.id, label })}
                    onClick={() => insert({ kind: "template", templateId: t.id }, label)} />
                );
              })}
            </Group>
          );
        })}
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-2">
      <p className="px-1 pb-1 text-2xs font-semibold uppercase tracking-wider text-muted">{title}</p>
      <div className="grid gap-0.5">{children}</div>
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
    <Button variant="outline" size="sm" className="mb-1 w-full" onClick={save}>
      <Bookmark className="size-3" /> Enregistrer la sélection comme composant
    </Button>
  );
}
