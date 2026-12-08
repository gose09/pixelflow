"use client";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { desktopBridge, useDesktopUpdate } from "@/lib/desktop-client";

/**
 * Inside the desktop app only: appears when a new version is published on the
 * server. Click = download, then click again = restart and install.
 */
export function DesktopUpdateButton({ dark }: { dark?: boolean }) {
  const state = useDesktopUpdate();
  if (!state || !["available", "downloading", "ready"].includes(state.status)) return null;
  const bridge = desktopBridge()!;
  const base = cn(
    "flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors",
    dark ? "h-9 w-full justify-center bg-accent text-white hover:bg-accent/90" : "h-8 bg-accent text-white hover:bg-accent/90",
  );
  if (state.status === "downloading") {
    return (
      <span className={cn(base, "cursor-default opacity-90")} data-testid="desktop-update" title="Téléchargement de la mise à jour">
        <Loader2 className="size-3.5 animate-spin" /> {Math.round(state.percent ?? 0)} %
      </span>
    );
  }
  if (state.status === "ready") {
    return (
      <button type="button" className={base} data-testid="desktop-update" onClick={() => void bridge.install()} title="Redémarrer StudioFlow pour installer la mise à jour">
        <RefreshCw className="size-3.5" /> {dark ? "Redémarrer" : "Redémarrer pour mettre à jour"}
      </button>
    );
  }
  return (
    <button type="button" className={base} data-testid="desktop-update" onClick={() => void bridge.download()} title={`Télécharger la version ${state.version ?? ""}`}>
      <Download className="size-3.5" /> {dark ? "Mise à jour" : `Nouvelle mise à jour${state.version ? ` (${state.version})` : ""}`}
    </button>
  );
}
