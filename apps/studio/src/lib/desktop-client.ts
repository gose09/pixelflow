"use client";
import { useEffect, useState } from "react";

/** State of the desktop app's updater, pushed by its preload script. */
export interface DesktopUpdateState {
  status: "idle" | "checking" | "none" | "available" | "downloading" | "ready" | "error";
  version?: string;
  percent?: number;
  message?: string;
}

/** API exposed by the desktop app (apps/desktop/preload.cjs) to the page it loads. */
export interface DesktopBridge {
  version: string;
  platform: string;
  getUpdateState(): Promise<DesktopUpdateState>;
  onUpdate(cb: (state: DesktopUpdateState) => void): () => void;
  check(): Promise<void>;
  download(): Promise<void>;
  install(): Promise<void>;
  changeServer(): Promise<void>;
}

export function desktopBridge(): DesktopBridge | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { studioflowDesktop?: DesktopBridge }).studioflowDesktop ?? null;
}

/** Updater state when running inside the desktop app, null in a browser. */
export function useDesktopUpdate(): DesktopUpdateState | null {
  const [state, setState] = useState<DesktopUpdateState | null>(null);
  useEffect(() => {
    const bridge = desktopBridge();
    if (!bridge) return;
    let alive = true;
    void bridge.getUpdateState().then((s) => alive && setState(s));
    const off = bridge.onUpdate((s) => setState(s));
    return () => {
      alive = false;
      off();
    };
  }, []);
  return state;
}
