"use client";
import { create } from "zustand";
import type { Role } from "./roles";

export interface Me { id: string; username: string; name: string; role: Role; color: string }
export interface AuthStatus { enabled: boolean; needsSetup: boolean; setupCodeRequired: boolean; user: Me | null }

interface AuthState {
  status: AuthStatus | null;
  refresh(): Promise<AuthStatus | null>;
}

/** Who is signed in (null user when accounts are off: local mode). */
export const useAuth = create<AuthState>()((set) => ({
  status: null,
  async refresh() {
    try {
      const s = (await fetch("/api/auth/status", { cache: "no-store" }).then((r) => r.json())) as AuthStatus;
      set({ status: s });
      return s;
    } catch {
      return null;
    }
  },
}));

export async function logout() {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.assign("/login");
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}
