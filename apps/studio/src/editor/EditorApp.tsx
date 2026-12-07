"use client";
import * as Tooltip from "@radix-ui/react-tooltip";
import { loadProject } from "@studioflow/core";
import { Boxes, FileStack, ImageIcon, Layers3, Loader2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { cn } from "@/lib/cn";
import { Canvas } from "./canvas/Canvas";
import { DragLayer } from "./canvas/DragLayer";
import { CodePanel } from "./code/CodePanel";
import { ExportDialog } from "./dialogs/ExportDialog";
import { SettingsDialog } from "./dialogs/SettingsDialog";
import { VersionsDialog } from "./dialogs/VersionsDialog";
import { useAutosave } from "./hooks/useAutosave";
import { useShortcuts } from "./hooks/useShortcuts";
import { AnimationsPanel } from "./left/AnimationsPanel";
import { AssetsPanel } from "./left/AssetsPanel";
import { ComponentsPanel } from "./left/ComponentsPanel";
import { LayersPanel } from "./left/LayersPanel";
import { PagesPanel } from "./left/PagesPanel";
import { PreviewFrame } from "./preview/PreviewFrame";
import { PropertiesPanel } from "./properties/PropertiesPanel";
import { useEditor, type LeftTab } from "./store";
import { TopBar } from "./TopBar";

export function EditorApp({ projectId }: { projectId: string }) {
  const project = useEditor((s) => s.project);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"export" | "settings" | "versions" | null>(null);
  const { flush } = useAutosave();
  useShortcuts();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/projects/${projectId}`);
      const data = await res.json().catch(() => ({}));
      if (cancelled) return;
      if (!res.ok) return setError(data.error ?? "Impossible de charger le projet");
      try {
        useEditor.getState().load(loadProject(data));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Projet invalide");
      }
    })();
    return () => { cancelled = true; };
  }, [projectId]);

  useEffect(() => {
    const onSave = () => void flush();
    window.addEventListener("sf:save", onSave);
    return () => window.removeEventListener("sf:save", onSave);
  }, [flush]);

  if (error) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 text-sm">
        <p className="text-danger">{error}</p>
        <Link href="/" className="text-accent-2 underline">Retour aux projets</Link>
      </div>
    );
  }
  if (!project || project.id !== projectId) {
    return <div className="flex h-screen items-center justify-center text-muted"><Loader2 className="size-5 animate-spin" /></div>;
  }

  return (
    <Tooltip.Provider>
      <div className="flex h-screen flex-col overflow-hidden" data-testid="editor">
        <TopBar onExport={() => setDialog("export")} onSettings={() => setDialog("settings")} onVersions={() => setDialog("versions")} onSave={() => void flush()} />
        <Group orientation="horizontal" className="min-h-0 flex-1" id="sf-main">
          <Panel id="left" defaultSize="260px" minSize="200px" maxSize="420px" className="flex flex-col bg-panel">
            <LeftPanel />
          </Panel>
          <Separator className="sf-sep" />
          <Panel id="center" minSize="320px">
            <CenterArea />
          </Panel>
          <Separator className="sf-sep" />
          <Panel id="right" defaultSize="280px" minSize="240px" maxSize="420px" className="bg-panel">
            <PropertiesPanel />
          </Panel>
        </Group>
        <DragLayer />
        <Toast />
        <ExportDialog open={dialog === "export"} onOpenChange={(o) => setDialog(o ? "export" : null)} flush={flush} />
        <SettingsDialog open={dialog === "settings"} onOpenChange={(o) => setDialog(o ? "settings" : null)} />
        <VersionsDialog open={dialog === "versions"} onOpenChange={(o) => setDialog(o ? "versions" : null)} flush={flush} />
      </div>
    </Tooltip.Provider>
  );
}

const TABS: { id: LeftTab; label: string; icon: typeof Layers3 }[] = [
  { id: "layers", label: "Calques", icon: Layers3 },
  { id: "components", label: "Composants", icon: Boxes },
  { id: "assets", label: "Fichiers", icon: ImageIcon },
  { id: "animations", label: "Animations", icon: Sparkles },
  { id: "pages", label: "Pages", icon: FileStack },
];

function LeftPanel() {
  const tab = useEditor((s) => s.leftTab);
  return (
    <>
      <div className="flex h-9 shrink-0 items-center gap-0.5 border-b border-line px-1.5" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} data-testid={`tab-${t.id}`} title={t.label} aria-label={t.label}
            onClick={() => useEditor.getState().set("leftTab", t.id)}
            className={cn("flex h-7 min-w-7 items-center justify-center gap-1 rounded-md px-1.5 text-2xs font-medium text-muted hover:text-fg", tab === t.id && "flex-1 bg-panel-3 text-fg")}>
            <t.icon className="size-3.5 shrink-0" />{tab === t.id && <span className="truncate">{t.label}</span>}
          </button>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        {tab === "layers" && <LayersPanel />}
        {tab === "components" && <ComponentsPanel />}
        {tab === "assets" && <AssetsPanel />}
        {tab === "animations" && <AnimationsPanel />}
        {tab === "pages" && <PagesPanel />}
      </div>
    </>
  );
}

function CenterArea() {
  const mode = useEditor((s) => s.mode);
  if (mode === "design") return <Canvas />;
  if (mode === "code") return <CodePanel />;
  if (mode === "preview") return <PreviewFrame />;
  return (
    <Group orientation="horizontal" id="sf-split">
      <Panel id="split-canvas" minSize="25%"><Canvas /></Panel>
      <Separator className="sf-sep" />
      <Panel id="split-code" defaultSize="45%" minSize="25%"><CodePanel /></Panel>
    </Group>
  );
}

function Toast() {
  const toast = useEditor((s) => s.toast);
  if (!toast) return null;
  return (
    <div role="status" className={cn(
      "sf-pop fixed bottom-4 left-1/2 z-[200] -translate-x-1/2 rounded-lg border px-3 py-2 text-xs shadow-2xl",
      toast.tone === "error" ? "border-danger/40 bg-[#2a1216] text-danger" : toast.tone === "ok" ? "border-ok/30 bg-panel-2 text-ok" : "border-line bg-panel-2 text-fg",
    )}>
      {toast.message}
    </div>
  );
}
