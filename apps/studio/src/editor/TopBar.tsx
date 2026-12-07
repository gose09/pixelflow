"use client";
import {
  AlertCircle, Check, ChevronDown, Cloud, CloudOff, Code2, Columns2, Download, Eye, Grid3x3, History, Loader2, Magnet, Monitor,
  PenTool, Redo2, RefreshCw, Settings, Smartphone, Tablet, Undo2,
} from "lucide-react";
import Link from "next/link";
import { Button, IconButton, Tip } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { currentPage, useEditor, type EditorMode } from "./store";

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#sfg)" />
      <path d="M8 15.5c1 .9 2.3 1.4 3.9 1.4 2 0 3.3-.9 3.3-2.3 0-3.2-6.9-1.8-6.9-5.4 0-1.4 1.3-2.4 3.2-2.4 1.3 0 2.4.4 3.3 1.1" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
      <defs><linearGradient id="sfg" x1="2" y1="2" x2="22" y2="22"><stop stopColor="#8f80ff" /><stop offset="1" stopColor="#5b46f5" /></linearGradient></defs>
    </svg>
  );
}

const MODES: { value: EditorMode; label: string; icon: typeof Eye }[] = [
  { value: "design", label: "Design", icon: PenTool },
  { value: "split", label: "Partagé", icon: Columns2 },
  { value: "code", label: "Code", icon: Code2 },
  { value: "preview", label: "Aperçu", icon: Eye },
];

export function TopBar({ onExport, onSettings, onVersions, onSave }: { onExport: () => void; onSettings: () => void; onVersions: () => void; onSave: () => void }) {
  const project = useEditor((s) => s.project);
  const page = useEditor((s) => currentPage(s));
  const mode = useEditor((s) => s.mode);
  const viewportId = useEditor((s) => s.viewportId);
  const viewportWidth = useEditor((s) => s.viewportWidth);
  const zoom = useEditor((s) => s.zoom);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const showGrid = useEditor((s) => s.showGrid);
  const snap = useEditor((s) => s.snapToGrid);
  const code = useEditor((s) => s.code);
  const s = useEditor.getState;
  if (!project) return null;

  const viewports = [
    { id: "desktop", label: "Desktop", width: 1280, icon: Monitor },
    ...project.breakpoints.map((b) => ({ id: b.id, label: b.label, width: b.previewWidth, icon: b.previewWidth < 640 ? Smartphone : Tablet })),
  ];
  const codeStatus = page?.codeOverride ? "preserved" : code?.status === "syntax-error" ? "error" : "synced";

  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line bg-panel px-2">
      <Link href="/" className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-panel-3" aria-label="Tous les projets">
        <Logo className="size-5" />
      </Link>
      <div className="flex min-w-0 items-center gap-1 text-xs">
        <span className="truncate font-medium text-fg" title={project.name}>{project.name}</span>
        <span className="text-muted">/</span>
        <Menu>
          <MenuTrigger asChild>
            <Button size="sm" className="max-w-40 text-xs text-fg-2" data-testid="page-switcher">
              <span className="truncate">{page?.name}</span><ChevronDown className="size-3" />
            </Button>
          </MenuTrigger>
          <MenuContent>
            {project.pages.map((p) => (
              <MenuItem key={p.id} onSelect={() => s().setPage(p.id)}>
                <span className="flex-1">{p.name}</span><span className="font-mono text-2xs text-muted">{p.path}</span>
              </MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem onSelect={() => s().set("leftTab", "pages")}>Gérer les pages…</MenuItem>
          </MenuContent>
        </Menu>
        <SaveIndicator onRetry={onSave} />
      </div>

      <div className="ml-2 flex items-center">
        <IconButton label="Annuler" shortcut="⌘Z" onClick={() => s().undo()} disabled={!canUndo}><Undo2 className="size-4" /></IconButton>
        <IconButton label="Rétablir" shortcut="⇧⌘Z" onClick={() => s().redo()} disabled={!canRedo}><Redo2 className="size-4" /></IconButton>
      </div>

      {/* viewport + zoom */}
      <div className="mx-auto flex items-center gap-2">
        <div className="flex items-center rounded-lg bg-panel-2 p-0.5" role="radiogroup" aria-label="Taille d'écran">
          {viewports.map((v) => (
            <Tip key={v.id} label={`${v.label} · ${v.width}px`}>
              <button type="button" role="radio" aria-checked={viewportId === v.id} aria-label={v.label}
                onClick={() => s().setViewport(v.id)}
                className={cn("flex h-7 items-center gap-1.5 rounded-md px-2 text-2xs text-muted hover:text-fg", viewportId === v.id && "bg-panel-3 text-fg")}>
                <v.icon className="size-3.5" />
                <span className="hidden xl:inline">{v.label}</span>
              </button>
            </Tip>
          ))}
        </div>
        <label className="flex items-center gap-1 text-2xs text-muted" title="Largeur d'affichage (px)">
          <input
            aria-label="Largeur d'affichage"
            type="number" min={240} max={2560} value={viewportWidth}
            onChange={(e) => { const w = Number(e.target.value); if (w >= 240 && w <= 2560) s().setViewport(viewportId, w); }}
            className="h-7 w-16 rounded-md bg-panel-2 px-1.5 text-right tabular-nums text-fg outline-none focus:ring-1 focus:ring-accent"
          />
          px
        </label>
        <Menu>
          <MenuTrigger asChild>
            <Button size="sm" className="w-16 tabular-nums" aria-label="Zoom">{Math.round(zoom * 100)}%<ChevronDown className="size-3" /></Button>
          </MenuTrigger>
          <MenuContent>
            <MenuItem shortcut="⌘+" onSelect={() => s().setZoom(zoom * 1.2)}>Zoom avant</MenuItem>
            <MenuItem shortcut="⌘-" onSelect={() => s().setZoom(zoom / 1.2)}>Zoom arrière</MenuItem>
            <MenuItem shortcut="⌘0" onSelect={() => s().setZoom(1)}>100%</MenuItem>
            <MenuItem shortcut="⇧1" onSelect={() => window.dispatchEvent(new Event("sf:fit"))}>Ajuster à la largeur</MenuItem>
          </MenuContent>
        </Menu>
        <IconButton label="Grille" shortcut="G" active={showGrid} onClick={() => s().set("showGrid", !showGrid)}><Grid3x3 className="size-4" /></IconButton>
        <IconButton label={`Aimanter à la grille (${s().gridSize}px)`} active={snap} onClick={() => s().set("snapToGrid", !snap)}><Magnet className="size-4" /></IconButton>
      </div>

      {/* modes */}
      <div className="flex items-center rounded-lg bg-panel-2 p-0.5" role="radiogroup" aria-label="Mode d'affichage">
        {MODES.map((m) => (
          <button key={m.value} type="button" role="radio" aria-checked={mode === m.value} data-testid={`mode-${m.value}`}
            onClick={() => s().set("mode", m.value)}
            className={cn("flex h-7 items-center gap-1.5 rounded-md px-2.5 text-2xs font-medium text-muted hover:text-fg", mode === m.value && "bg-panel-3 text-fg")}>
            <m.icon className="size-3.5" />{m.label}
          </button>
        ))}
      </div>

      <Tip label={codeStatus === "synced" ? "Le code est synchronisé avec le design" : codeStatus === "error" ? "Erreur de syntaxe : code non appliqué" : "Code personnalisé conservé : synchro visuelle en pause"}>
        <Button size="sm" variant="outline" onClick={() => s().set("mode", mode === "design" ? "split" : mode)} aria-label="État de la synchronisation du code"
          className={cn(codeStatus === "error" && "border-danger/50 text-danger", codeStatus === "preserved" && "border-warn/50 text-warn")}>
          <RefreshCw className="size-3" />
          {codeStatus === "synced" ? "Synchronisé" : codeStatus === "error" ? "Erreur" : "Personnalisé"}
        </Button>
      </Tip>

      <div className="flex items-center gap-0.5">
        <IconButton label="Historique des versions" onClick={onVersions}><History className="size-4" /></IconButton>
        <IconButton label="Réglages du projet" onClick={onSettings}><Settings className="size-4" /></IconButton>
        <Button variant="primary" onClick={onExport} data-testid="export"><Download className="size-3.5" />Exporter</Button>
      </div>
    </header>
  );
}

function SaveIndicator({ onRetry }: { onRetry: () => void }) {
  const save = useEditor((s) => s.save);
  const map = {
    saved: { icon: Check, text: "Enregistré", cls: "text-muted" },
    dirty: { icon: Cloud, text: "Non enregistré", cls: "text-muted" },
    saving: { icon: Loader2, text: "Enregistrement…", cls: "text-muted" },
    error: { icon: CloudOff, text: "Échec de l'enregistrement", cls: "text-danger" },
    conflict: { icon: AlertCircle, text: "Conflit", cls: "text-warn" },
  }[save.status];
  const Icon = map.icon;
  return (
    <Tip label={save.error ?? (save.savedAt ? `Enregistré automatiquement à ${new Date(save.savedAt).toLocaleTimeString("fr-FR")}` : "Enregistrement automatique activé")}>
      <button type="button" onClick={save.status === "error" ? onRetry : save.status === "conflict" ? () => window.location.reload() : undefined}
        className={cn("ml-1 flex items-center gap-1 rounded px-1 text-2xs", map.cls)} data-testid="save-status" data-status={save.status}>
        <Icon className={cn("size-3", save.status === "saving" && "animate-spin")} />
        {map.text}
        {save.status === "conflict" && <span className="underline">recharger</span>}
      </button>
    </Tip>
  );
}
