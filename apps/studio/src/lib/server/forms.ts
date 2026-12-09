/**
 * Form submissions sent by published sites to `/api/f/<projectId>`.
 *
 * - Stored per project in `<data>/submissions/<projectId>.jsonl` (one JSON line per answer).
 * - Optional webhook per project (`<data>/submissions/<projectId>.json`): each answer is
 *   also POSTed as JSON (Zapier, Make, n8n, Slack…), fire-and-forget.
 * - Public endpoint: sizes are capped and senders rate-limited; a `_gotcha` honeypot
 *   field silently drops bots.
 */
import { defaultDataDir } from "@studioflow/storage";
import { ID_RE, newId } from "@studioflow/core";
import { appendFile, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export interface Submission {
  id: string;
  at: string;
  /** Form name (`?form=` of the action URL). */
  form: string;
  /** Page that sent it (Referer), when the browser gives it. */
  page?: string;
  fields: Record<string, string>;
}
export interface FormsConfig { webhook?: string }

export const MAX_BODY_BYTES = 64 * 1024;
export const MAX_FIELDS = 50;
export const MAX_VALUE = 5000;
/** Beyond this many answers the oldest ones are dropped. */
export const MAX_SUBMISSIONS = 5000;
const FORM_RE = /^[A-Za-z0-9_-]{1,40}$/;

const dir = () => path.join(defaultDataDir(), "submissions");
function fileOf(projectId: string, ext: "jsonl" | "json") {
  if (!ID_RE.test(projectId)) throw new Error("Identifiant invalide");
  return path.join(dir(), `${projectId}.${ext}`);
}

export function formName(v: string | null): string {
  return v && FORM_RE.test(v) ? v : "formulaire";
}

/** Keep plain text fields only; meta fields start with "_". */
export function cleanFields(entries: Iterable<[string, unknown]>): { fields: Record<string, string>; spam: boolean } {
  const fields: Record<string, string> = {};
  let spam = false;
  let n = 0;
  for (const [rawKey, value] of entries) {
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") continue;
    const key = rawKey.trim().slice(0, 100);
    if (!key) continue;
    if (key === "_gotcha") {
      if (String(value).trim()) spam = true;
      continue;
    }
    if (key.startsWith("_") || key === "__proto__") continue;
    if (n >= MAX_FIELDS) break;
    const v = String(value).slice(0, MAX_VALUE);
    fields[key] = Object.hasOwn(fields, key) ? `${fields[key]}, ${v}` : v;
    n++;
  }
  return { fields, spam };
}

export async function addSubmission(projectId: string, input: Omit<Submission, "id" | "at">): Promise<Submission> {
  const sub: Submission = { id: newId("sub_"), at: new Date().toISOString(), ...input };
  await mkdir(dir(), { recursive: true });
  await appendFile(fileOf(projectId, "jsonl"), `${JSON.stringify(sub)}\n`, { mode: 0o600 });
  // Compact once in a while so the file never grows without bound.
  const size = (await stat(fileOf(projectId, "jsonl"))).size;
  if (size > 2 * 1024 * 1024) {
    const all = await listSubmissions(projectId);
    if (all.length > MAX_SUBMISSIONS) await writeAll(projectId, all.slice(-MAX_SUBMISSIONS));
  }
  return sub;
}

export async function listSubmissions(projectId: string): Promise<Submission[]> {
  let text: string;
  try {
    text = await readFile(fileOf(projectId, "jsonl"), "utf8");
  } catch {
    return [];
  }
  const out: Submission[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line) as Submission);
    } catch { /* torn line: skip */ }
  }
  return out;
}

async function writeAll(projectId: string, subs: Submission[]) {
  const file = fileOf(projectId, "jsonl");
  const tmp = `${file}.${Date.now()}.tmp`;
  await writeFile(tmp, subs.map((s) => `${JSON.stringify(s)}\n`).join(""), { mode: 0o600 });
  await rename(tmp, file);
}

/** Delete some answers, or all of them when `ids` is omitted. */
export async function deleteSubmissions(projectId: string, ids?: string[]): Promise<number> {
  const all = await listSubmissions(projectId);
  if (!ids) {
    await rm(fileOf(projectId, "jsonl"), { force: true });
    return all.length;
  }
  const drop = new Set(ids);
  const keep = all.filter((s) => !drop.has(s.id));
  await writeAll(projectId, keep);
  return all.length - keep.length;
}

/** Everything of a deleted project. */
export async function deleteProjectForms(projectId: string): Promise<void> {
  await rm(fileOf(projectId, "jsonl"), { force: true });
  await rm(fileOf(projectId, "json"), { force: true });
}

export async function readFormsConfig(projectId: string): Promise<FormsConfig> {
  try {
    return JSON.parse(await readFile(fileOf(projectId, "json"), "utf8")) as FormsConfig;
  } catch {
    return {};
  }
}

export async function writeFormsConfig(projectId: string, config: FormsConfig): Promise<void> {
  await mkdir(dir(), { recursive: true });
  await writeFile(fileOf(projectId, "json"), JSON.stringify(config, null, 2), { mode: 0o600 });
}

export function validWebhook(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** POST the answer to the project's webhook, without delaying the visitor. */
export function sendWebhook(url: string, projectId: string, sub: Submission): void {
  void fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "StudioFlow-Forms" },
    body: JSON.stringify({ type: "form.submission", projectId, ...sub }),
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  }).catch((e: unknown) => console.warn(`Webhook de formulaire en échec (${projectId}) :`, e instanceof Error ? e.message : e));
}

/* --------------------------------------------------------- rate limiting */

const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

/** True when this sender may submit again (20 answers per 10 minutes per project). */
export function allowSubmission(key: string, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return true;
}

/** CSV with one column per field name (Excel-friendly: BOM + semicolons). */
export function submissionsCsv(subs: Submission[]): string {
  const keys = [...new Set(subs.flatMap((s) => Object.keys(s.fields)))];
  const cell = (v: string) => {
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; // no formula injection in spreadsheets
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows = [["Date", "Formulaire", "Page", ...keys], ...subs.map((s) => [s.at, s.form, s.page ?? "", ...keys.map((k) => s.fields[k] ?? "")])];
  return `﻿${rows.map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}
