"use client";
import * as Tooltip from "@radix-ui/react-tooltip";
import { PublishDialog } from "./dialogs/PublishDialog";
import { useAuth } from "@/lib/auth-client";
import { loadProject } from "@studioflow/core";
import { FileStack, House, ImageIcon, Layers3, Loader2, MessageSquareText, Plus, Settings, SlidersHorizontal, Sparkles, Zap } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { cn } from "@/lib/cn";
import { Canvas } from "./canvas/Canvas";
import { DragLayer } from "./canvas/DragLayer";
import { CodePanel } from "./code/CodePanel";
import { ExportDialog } from "./dialogs/ExportDialog";
import { SettingsDialog } from "./dialogs/SettingsDialog";
import { usePresenceConnection } from "./presence/presence";
import { AccountMenu } from "@/components/auth/AccountMenu";
import { VersionsDialog } from "./dialogs/VersionsDialog";
import { useAutosave } from "./hooks/useAutosave";
import { useShortcuts } from "./hooks/useShortcuts";
import { AnimationsPanel } from "./left/AnimationsPanel";
import { AssetsPanel } from "./left/AssetsPanel";
import { ComponentsPanel } from "./left/ComponentsPanel";
import { AssistantPanel } from "./assistant/AssistantPanel";
import { useExternalChanges } from "./hooks/useExternalChanges";
import { NewPageDialog } from "./dialogs/NewPageDialog";
import { LayersPanel } from "./left/LayersPanel";
import { PagesPanel } from "./left/PagesPanel";
import { PreviewFrame } from "./preview/PreviewFrame";
import { PropertiesPanel } from "./properties/PropertiesPanel";
import { setAssetToken, useEditor, type LeftTab, type RightTab } from "./store";
import { TopBar } from "./TopBar";

export function EditorApp({ projectId }: { projectId: string }) {
  const project = useEditor((s) => s.project);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"export" | "publish" | "settings" | "versions" | null>(null);
  const { flush } = useAutosave();
  useShortcuts();
  useExternalChanges(projectId);
  usePresenceConnection(projectId);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/projects/${projectId}`);
      const data = await res.json().catch(() => ({}));
      if (cancelled) return;
      if (!res.ok) return setError(data.error ?? "Impossible de charger le projet");
      try {
        useEditor.getState().load(loadProject(data));
        // The sandboxed preview cannot send the session cookie: assets carry a signed token.
        void fetch(`/api/auth/asset-token?projectId=${encodeURIComponent(projectId)}`).then((r) => (r.ok ? r.json() : null)).then((d) => setAssetToken(d?.token ?? null));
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
      <div className="flex h-screen flex-col overflow-hidden bg-bg" data-testid="editor">
        <TopBar onExport={() => setDialog("export")} onPublish={() => setDialog("publish")} onSettings={() => setDialog("settings")} onVersions={() => setDialog("versions")} onSave={() => void flush()} />
        <div className="flex min-h-0 flex-1">
          <Rail onSettings={() => setDialog("settings")} />
          <Group orientation="horizontal" className="min-h-0 flex-1" id="sf-main-v2">
            <Panel id="left" defaultSize="288px" minSize="240px" maxSize="460px" className="flex flex-col border-r border-line bg-panel">
              <LeftPanel />
            </Panel>
            <Separator className="sf-sep" />
            <Panel id="center" minSize="320px">
              <CenterArea />
            </Panel>
            <Separator className="sf-sep" />
            <Panel id="right" defaultSize="292px" minSize="248px" maxSize="440px" className="flex flex-col bg-panel">
              <RightPanel />
            </Panel>
          </Group>
        </div>
        <DragLayer />
        <Toast />
        <NewPageDialog />
        <ExportDialog open={dialog === "export"} onOpenChange={(o) => setDialog(o ? "export" : null)} flush={flush} />
        <PublishDialog open={dialog === "publish"} onOpenChange={(o) => setDialog(o ? "publish" : null)} flush={flush} />
        <SettingsDialog open={dialog === "settings"} onOpenChange={(o) => setDialog(o ? "settings" : null)} />
        <VersionsDialog open={dialog === "versions"} onOpenChange={(o) => setDialog(o ? "versions" : null)} flush={flush} />
      </div>
    </Tooltip.Provider>
  );
}

const TABS: { id: LeftTab; label: string; title: string; icon: typeof Layers3 }[] = [
  { id: "add", label: "Ajouter", title: "Ajouter des blocs et des éléments", icon: Plus },
  { id: "pages", label: "Pages", title: "Pages et SEO", icon: FileStack },
  { id: "assets", label: "Médias", title: "Images, vidéos et polices", icon: ImageIcon },
  { id: "animations", label: "Animations", title: "Bibliothèque et timelines d'animation", icon: Zap },
  { id: "assistant", label: "Claude", title: "Assistant Claude", icon: Sparkles },
];

/** Dark navy icon rail: one click = one tool. */
function Rail({ onSettings }: { onSettings: () => void }) {
  const tab = useEditor((s) => s.leftTab);
  // Client accounts do not use the Claude assistant (its key is the team's).
  const isClient = useAuth((s) => s.status?.user?.role === "client");
  return (
    <nav className="flex w-[60px] shrink-0 flex-col items-center gap-1 bg-navy py-2" aria-label="Outils">
      {TABS.filter((t) => !(isClient && t.id === "assistant")).map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} data-testid={`tab-${t.id}`} title={t.title} aria-label={t.label}
          onClick={() => useEditor.getState().set("leftTab", t.id)}
          className={cn(
            "flex w-12 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium text-white/55 transition-colors hover:bg-navy-2 hover:text-white",
            tab === t.id && "bg-accent text-white hover:bg-accent",
          )}>
          <t.icon className="size-[18px]" strokeWidth={1.8} />
          {t.label}
        </button>
      ))}
      <div className="mt-auto flex flex-col items-center gap-1">
        <AccountMenu dark />
        <button type="button" onClick={onSettings} title="Réglages du projet" aria-label="Réglages du projet"
          className="flex size-10 items-center justify-center rounded-lg text-white/55 hover:bg-navy-2 hover:text-white">
          <Settings className="size-[18px]" strokeWidth={1.8} />
        </button>
        <Link href="/" title="Tous les projets" aria-label="Tous les projets" className="flex size-10 items-center justify-center rounded-lg text-white/55 hover:bg-navy-2 hover:text-white">
          <House className="size-[18px]" strokeWidth={1.8} />
        </Link>
      </div>
    </nav>
  );
}

function LeftPanel() {
  const tab = useEditor((s) => s.leftTab);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {tab === "add" && <ComponentsPanel />}
      {tab === "pages" && <PagesPanel />}
      {tab === "assets" && <AssetsPanel />}
      {tab === "animations" && <AnimationsPanel />}
      {tab === "assistant" && <AssistantPanel />}
    </div>
  );
}

const RIGHT_TABS: { id: RightTab; label: string; icon: typeof Layers3 }[] = [
  { id: "design", label: "Design", icon: SlidersHorizontal },
  { id: "interactions", label: "Interactions", icon: MessageSquareText },
  { id: "layers", label: "Calques", icon: Layers3 },
];

function RightPanel() {
  const tab = useEditor((s) => s.rightTab);
  return (
    <>
      <div className="flex h-11 shrink-0 items-end gap-4 border-b border-line px-4" role="tablist" aria-label="Panneau de droite">
        {RIGHT_TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} data-testid={`tab-${t.id}`}
            onClick={() => useEditor.getState().set("rightTab", t.id)}
            className={cn("-mb-px border-b-2 border-transparent pb-2.5 text-xs font-medium text-muted hover:text-fg", tab === t.id && "border-accent text-fg")}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        {tab === "design" && <PropertiesPanel section="design" />}
        {tab === "interactions" && <PropertiesPanel section="interactions" />}
        {tab === "layers" && <LayersPanel />}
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
      toast.tone === "error" ? "border-danger/40 bg-red-50 text-danger" : toast.tone === "ok" ? "border-ok/30 bg-panel text-ok" : "border-line bg-panel text-fg",
    )}>
      {toast.message}
    </div>
  );
}
