"use client";
import { setEditorFlag, renameNode, type Page, type SFNode } from "@studioflow/core";
import {
  Box, ChevronRight, Component, Eye, EyeOff, FormInput, Heading, Image as ImageIcon, Link2, Lock, Minus, MousePointerClick,
  MoveVertical, PanelTop, Shapes, Text, Type, Unlock, Video,
} from "lucide-react";
import { useEffect, useState, type ComponentType } from "react";
import { cn } from "@/lib/cn";
import { beginDrag } from "../canvas/dnd";
import { currentPage, topLevelSelection, useEditor } from "../store";

const ICONS: Record<SFNode["type"], ComponentType<{ className?: string }>> = {
  container: Box, heading: Heading, text: Text, button: MousePointerClick, link: Link2, image: ImageIcon, video: Video,
  icon: Shapes, divider: Minus, spacer: MoveVertical, form: PanelTop, input: FormInput, textarea: FormInput, label: Type,
};

export const TYPE_LABELS: Record<SFNode["type"], string> = {
  container: "Conteneur", heading: "Titre", text: "Texte", button: "Bouton", link: "Lien", image: "Image", video: "Vidéo",
  icon: "Icône", divider: "Séparateur", spacer: "Espace", form: "Formulaire", input: "Champ", textarea: "Zone de texte", label: "Étiquette",
};

export function layerLabel(n: SFNode): string {
  if (n.name) return n.name;
  if (n.props.text) return n.props.text.slice(0, 40);
  if (n.type === "container") return n.tag && n.tag !== "div" ? n.tag : "Conteneur";
  if (n.type === "icon") return n.props.icon ?? "Icône";
  return TYPE_LABELS[n.type];
}

export function LayersPanel() {
  const page = useEditor((s) => currentPage(s));
  const selection = useEditor((s) => s.selection);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  // Reveal the selected element: expand its ancestors.
  useEffect(() => {
    if (!page || !selection.length) return;
    const parents = new Map<string, string>();
    for (const n of Object.values(page.nodes)) for (const c of n.children) parents.set(c, n.id);
    setCollapsed((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (const id of selection) {
        let p = parents.get(id);
        while (p) {
          if (next.delete(p)) changed = true;
          p = parents.get(p);
        }
      }
      return changed ? next : prev;
    });
    const el = document.querySelector(`[data-layer-id="${selection[selection.length - 1]}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [selection, page]);

  if (!page) return null;
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <div className="flex-1 overflow-auto py-1" role="tree" aria-label="Calques" data-testid="layers">
      <LayerRow page={page} id={page.rootId} depth={0} collapsed={collapsed} toggle={toggle} />
    </div>
  );
}

function LayerRow({ page, id, depth, collapsed, toggle }: { page: Page; id: string; depth: number; collapsed: Set<string>; toggle: (id: string) => void }) {
  const node = page.nodes[id];
  const selected = useEditor((s) => s.selection.includes(id));
  const hovered = useEditor((s) => s.hoverId === id);
  const [renaming, setRenaming] = useState(false);
  if (!node) return null;
  const Icon = ICONS[node.type];
  const isRoot = id === page.rootId;
  const open = !collapsed.has(id);
  const s = useEditor.getState;

  return (
    <>
      <div
        role="treeitem"
        aria-selected={selected}
        aria-expanded={node.children.length ? open : undefined}
        data-layer-id={id}
        data-depth={depth}
        onPointerDown={(e) => {
          if (e.button !== 0 || renaming) return;
          if (e.shiftKey || e.metaKey) return s().select([id], "toggle");
          if (!s().selection.includes(id)) s().select([id]);
          if (isRoot || node.editor.locked) return;
          const sel = topLevelSelection(page, s().selection).filter((i) => i !== page.rootId);
          beginDrag(e, { kind: "move", ids: sel.length ? sel : [id], label: layerLabel(node) });
        }}
        onPointerEnter={() => s().setHover(id)}
        onPointerLeave={() => s().setHover(null)}
        onDoubleClick={() => !isRoot && setRenaming(true)}
        className={cn(
          "group flex h-7 cursor-default select-none items-center gap-1 pr-1 text-xs",
          selected ? "bg-accent-soft text-fg" : hovered ? "bg-panel-3/60 text-fg" : "text-fg-2",
          node.editor.hidden && "opacity-45",
        )}
        style={{ paddingLeft: 6 + depth * 12 }}
      >
        <button
          type="button"
          aria-label={open ? "Replier" : "Déplier"}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => toggle(id)}
          className={cn("flex size-4 items-center justify-center rounded text-muted hover:text-fg", !node.children.length && "invisible")}
        >
          <ChevronRight className={cn("size-3 transition-transform", open && "rotate-90")} />
        </button>
        {node.instance
          ? <Component className="size-3.5 shrink-0 text-component" aria-label="Composant lié" />
          : <Icon className={cn("size-3.5 shrink-0", node.editor.master ? "text-component/70" : node.name ? "text-accent-2" : "text-muted")} />}
        {renaming ? (
          <input
            autoFocus
            defaultValue={node.name ?? ""}
            placeholder={layerLabel(node)}
            aria-label="Renommer le calque"
            className="h-5 min-w-0 flex-1 rounded border border-accent bg-panel-2 px-1 text-xs outline-none"
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") setRenaming(false);
            }}
            onBlur={(e) => {
              const v = e.target.value;
              setRenaming(false);
              s().commit("Rename", (_p, pg) => renameNode(pg, id, v));
            }}
          />
        ) : (
          <span className={cn("min-w-0 flex-1 truncate", node.name && "font-medium")}>{isRoot ? "Page" : layerLabel(node)}</span>
        )}
        {!isRoot && (
          <span className={cn("flex items-center gap-0.5", !(node.editor.hidden || node.editor.locked) && "opacity-0 group-hover:opacity-100")}>
            <button type="button" aria-label={node.editor.locked ? "Déverrouiller" : "Verrouiller"} title={node.editor.locked ? "Déverrouiller" : "Verrouiller"} onPointerDown={(e) => e.stopPropagation()}
              onClick={() => s().commit("Lock", (_p, pg) => setEditorFlag(pg, id, "locked", !node.editor.locked))}
              className="rounded p-0.5 text-muted hover:text-fg">
              {node.editor.locked ? <Lock className="size-3" /> : <Unlock className="size-3" />}
            </button>
            <button type="button" aria-label={node.editor.hidden ? "Afficher" : "Masquer"} title={node.editor.hidden ? "Afficher (éditeur uniquement)" : "Masquer dans l'éditeur"} onPointerDown={(e) => e.stopPropagation()}
              onClick={() => s().commit("Toggle visibility", (_p, pg) => setEditorFlag(pg, id, "hidden", !node.editor.hidden))}
              className="rounded p-0.5 text-muted hover:text-fg">
              {node.editor.hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
            </button>
          </span>
        )}
      </div>
      {open && node.children.map((c) => <LayerRow key={c} page={page} id={c} depth={depth + 1} collapsed={collapsed} toggle={toggle} />)}
    </>
  );
}
