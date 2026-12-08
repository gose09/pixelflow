"use client";
import { create } from "zustand";

export interface ToolNote { name: string; ok: boolean; summary: string; /** Screenshot previews (data URLs) for view_page. */ images?: string[] }
export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  /** Short text shown instead of `text` in the user bubble (e.g. a design review request). */
  label?: string;
  /** Joined reference images (data URLs, previews only). */
  images?: string[];
  tools: ToolNote[];
  error?: string;
}
export interface AiConfig { configured: boolean; source: "env" | "file" | null; hint: string | null; model: string; mcpCommand: string }

/** Conversation state lives outside the panel so switching tools keeps it. */
interface AssistantState {
  config: AiConfig | null;
  messages: ChatMessage[];
  /** Raw API conversation (thinking blocks included), sent back unchanged on each turn. */
  history: unknown[];
  busy: boolean;
  abort: AbortController | null;
  projectId: string | null;
  set(patch: Partial<AssistantState>): void;
  update(id: number, fn: (m: ChatMessage) => ChatMessage): void;
  reset(): void;
}

export const useAssistant = create<AssistantState>()((set) => ({
  config: null,
  messages: [],
  history: [],
  busy: false,
  abort: null,
  projectId: null,
  set: (patch) => set(patch),
  update: (id, fn) => set((s) => ({ messages: s.messages.map((m) => (m.id === id ? fn(m) : m)) })),
  reset: () => set({ messages: [], history: [], busy: false, abort: null }),
}));
