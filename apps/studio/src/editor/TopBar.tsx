"use client";
import { DesktopUpdateButton } from "@/components/desktop/UpdateButton";
import { LiveButtons } from "./LiveButtons";
import { PeerAvatars } from "./presence/PeerLayers";
import { useAuth } from "@/lib/auth-client";
import {
  AlertCircle, Check, ChevronDown, Cloud, CloudOff, Code2, Columns2, Download, Eye, Rocket, Grid3x3, History, Loader2, Magnet, Monitor,
  PenTool, Plus, Redo2, RefreshCw, Smartphone, Sparkles, Tablet, Undo2,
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
      <defs><linearGradient id="sfg" x1="2" y1="2" x2="22" y2="22"><stop stopColor="#3b82f6" /><stop offset="1" stopColor="#1d4ed8" /></linearGradient></defs>
    </svg>
  );
}

const MODES: { value: EditorMode; label: string; icon: typeof Eye }[] = [
  { value: "design", label: "Design", icon: PenTool },
  { value: "split", label: "Design + code", icon: Columns2 },
  { value: "code", label: "Code", icon: Code2 },
];

export function TopBar({ onExport, onPublish, onVersions, onSave }: { onExport: () => void; onPublish: () => void; onSettings?: () => void; onVersions: () => void; onSave: () => void }) {
  const project = useEditor((s) => s.project);
  const isClient = useAuth((s) => s.status?.user?.role === "client");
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

  const preview = mode === "preview";
  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
      <Link href="/" className="flex items-center rounded-lg p-1 hover:bg-panel-3" aria-label="Tous les projets">
        <Logo className="size-7" />
      </Link>
      <div className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-[13px] font-semibold text-fg" title={project.name}>{project.name}</span>
        <div className="flex items-center gap-1">
          <Menu>
            <MenuTrigger asChild>
              <button type="button" className="flex max-w-44 items-center gap-1 rounded text-2xs text-muted hover:text-fg" data-testid="page-switcher">
                <span className="truncate">{page?.name}</span><ChevronDown className="size-3 shrink-0" />
              </button>
            </MenuTrigger>
            <MenuContent>
              {project.pages.map((p) => (
                <MenuItem key={p.id} onSelect={() => s().setPage(p.id)}>
                  <span className="flex-1">{p.name}</span><span className="font-mono text-2xs text-muted">{p.path}</span>
                </MenuItem>
              ))}
              <MenuSeparator />
              <MenuItem onSelect={() => s().set("newPageOpen", true)}><Plus className="size-3" /> Nouvelle page…</MenuItem>
              <MenuItem onSelect={() => s().set("leftTab", "pages")}>Gérer les pages et le SEO…</MenuItem>
            </MenuContent>
          </Menu>
          <span className="text-line-strong">·</span>
          <SaveIndicator onRetry={onSave} />
        </div>
      </div>

      <div className="ml-1 flex items-center">
        <IconButton label="Annuler" shortcut="⌘Z" onClick={() => s().undo()} disabled={!canUndo}><Undo2 className="size-4" /></IconButton>
        <IconButton label="Rétablir" shortcut="⇧⌘Z" onClick={() => s().redo()} disabled={!canRedo}><Redo2 className="size-4" /></IconButton>
      </div>

      {/* devices + width + zoom */}
      <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2">
        <div className="flex items-center gap-0.5 rounded-lg border border-line bg-panel-2 p-0.5" role="radiogroup" aria-label="Taille d'écran">
          {viewports.map((v) => (
            <Tip key={v.id} label={`${v.label} · ${v.width}px`}>
              <button type="button" role="radio" aria-checked={viewportId === v.id} aria-label={v.label}
                onClick={() => s().setViewport(v.id)}
                className={cn("flex h-7 w-9 items-center justify-center rounded-md text-muted transition-colors hover:text-fg", viewportId === v.id && "bg-accent text-white shadow-sm hover:text-white")}>
                <v.icon className="size-4" />
              </button>
            </Tip>
          ))}
        </div>
        <label className="flex h-8 items-center gap-1 rounded-lg border border-line bg-panel px-2 text-2xs font-medium text-muted" title="Largeur d'affichage (px)">
          <input
            aria-label="Largeur d'affichage"
            type="number" min={240} max={2560} value={viewportWidth}
            onChange={(e) => { const w = Number(e.target.value); if (w >= 240 && w <= 2560) s().setViewport(viewportId, w); }}
            className="w-11 bg-transparent text-right text-xs tabular-nums text-fg outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
          PX
        </label>
        <Menu>
          <MenuTrigger asChild>
            <button type="button" className="flex h-8 w-[70px] items-center justify-between rounded-lg border border-line bg-panel px-2 text-xs tabular-nums text-fg hover:border-line-strong" aria-label="Zoom">
              {Math.round(zoom * 100)}%<ChevronDown className="size-3 text-muted" />
            </button>
          </MenuTrigger>
          <MenuContent>
            <MenuItem shortcut="⌘+" onSelect={() => s().setZoom(zoom * 1.2)}>Zoom avant</MenuItem>
            <MenuItem shortcut="⌘-" onSelect={() => s().setZoom(zoom / 1.2)}>Zoom arrière</MenuItem>
            <MenuItem shortcut="⌘0" onSelect={() => s().setZoom(1)}>100%</MenuItem>
            <MenuItem shortcut="⇧1" onSelect={() => window.dispatchEvent(new Event("sf:fit"))}>Ajuster à la largeur</MenuItem>
            <MenuSeparator />
            <MenuItem shortcut="G" onSelect={() => s().set("showGrid", !showGrid)}><Grid3x3 className="size-3" /> {showGrid ? "Masquer la grille" : "Afficher la grille"}</MenuItem>
            <MenuItem onSelect={() => s().set("snapToGrid", !snap)}><Magnet className="size-3" /> {snap ? "Ne plus aimanter" : `Aimanter à la grille (${s().gridSize}px)`}</MenuItem>
          </MenuContent>
        </Menu>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <DesktopUpdateButton />
        <PeerAvatars />
        <LiveButtons />
        <div className="flex items-center gap-0.5 rounded-lg border border-line bg-panel-2 p-0.5" role="radiogroup" aria-label="Mode d'affichage">
          {MODES.map((m) => (
            <Tip key={m.value} label={m.label}>
              <button type="button" role="radio" aria-checked={mode === m.value} aria-label={m.label} data-testid={`mode-${m.value}`}
                onClick={() => s().set("mode", m.value)}
                className={cn("flex h-7 w-8 items-center justify-center rounded-md text-muted hover:text-fg", mode === m.value && "bg-panel text-accent shadow-sm")}>
                <m.icon className="size-4" />
              </button>
            </Tip>
          ))}
        </div>
        {codeStatus !== "synced" && (
          <Tip label={codeStatus === "error" ? "Erreur de syntaxe : code non appliqué" : "Code personnalisé conservé : synchro visuelle en pause"}>
            <Button size="sm" variant="outline" onClick={() => s().set("mode", "split")} aria-label="État de la synchronisation du code"
              className={cn(codeStatus === "error" && "border-danger/50 text-danger", codeStatus === "preserved" && "border-warn/50 text-warn")}>
              <RefreshCw className="size-3" />{codeStatus === "error" ? "Erreur" : "Personnalisé"}
            </Button>
          </Tip>
        )}
        <IconButton label={preview ? "Quitter l'aperçu" : "Aperçu"} active={preview} data-testid="mode-preview" onClick={() => s().set("mode", preview ? "design" : "preview")} className="size-8 rounded-lg border border-line">
          <Eye className="size-4" />
        </IconButton>
        <IconButton label="Historique des versions" onClick={onVersions} className="size-8 rounded-lg border border-line"><History className="size-4" /></IconButton>
        <Button variant="outline" onClick={() => s().set("leftTab", "assistant")} className="h-8 rounded-lg" data-testid="open-assistant">
          <Sparkles className="size-3.5 text-accent" /> Claude
        </Button>
        {!isClient && <Button variant="outline" onClick={onPublish} data-testid="publish" className="h-8 rounded-lg px-3"><Rocket className="size-3.5" />Publier</Button>}
        <Button variant="primary" onClick={onExport} data-testid="export" className="h-8 rounded-lg px-3.5"><Download className="size-3.5" />Exporter</Button>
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
        className={cn("flex items-center gap-1 rounded text-2xs", map.cls)} data-testid="save-status" data-status={save.status}>
        <Icon className={cn("size-3", save.status === "saving" && "animate-spin")} />
        {map.text}
        {save.status === "conflict" && <span className="underline">recharger</span>}
      </button>
    </Tip>
  );
}
