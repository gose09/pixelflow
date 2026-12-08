import "server-only";
import { defaultDataDir } from "@studioflow/storage";
import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * The Anthropic API key never enters a project document, an export or the
 * browser: it lives in ANTHROPIC_API_KEY or in a 0600 file next to the data
 * directory (outside `projects/`), and is only read by server routes.
 */
export const KEY_RE = /^sk-ant-[A-Za-z0-9_-]{20,300}$/;

const file = () => path.join(defaultDataDir(), "settings", "anthropic.json");

export type KeySource = "env" | "file" | null;

export async function readApiKey(): Promise<{ key: string | null; source: KeySource }> {
  if (process.env.ANTHROPIC_API_KEY) return { key: process.env.ANTHROPIC_API_KEY, source: "env" };
  try {
    const data = JSON.parse(await readFile(file(), "utf8")) as { apiKey?: unknown };
    if (typeof data.apiKey === "string" && KEY_RE.test(data.apiKey)) return { key: data.apiKey, source: "file" };
  } catch {
    /* no key saved */
  }
  return { key: null, source: null };
}

export async function saveApiKey(key: string): Promise<void> {
  if (!KEY_RE.test(key)) throw new Error("invalid key");
  await mkdir(path.dirname(file()), { recursive: true, mode: 0o700 });
  await writeFile(file(), JSON.stringify({ apiKey: key }), { mode: 0o600 });
  await chmod(file(), 0o600).catch(() => {});
}

export async function deleteApiKey(): Promise<void> {
  await rm(file(), { force: true });
}

/** "sk-ant-…a1b2": enough to recognise a key, useless to steal it. */
export function maskKey(key: string): string {
  return `sk-ant-…${key.slice(-4)}`;
}

export const AI_MODEL = "claude-opus-5-5";
