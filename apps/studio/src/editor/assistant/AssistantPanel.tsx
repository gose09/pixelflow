"use client";
import { loadProject, type Project } from "@studioflow/core";
import { ArrowUp, Check, Copy, ExternalLink, FileSearch, Globe, ImagePlus, KeyRound, Loader2, LogOut, MoreHorizontal, Paperclip, RotateCcw, ScanEye, Sparkles, Square, Terminal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { useEditor } from "../store";
import { CritiqueCards, Markdown, critiquePrompt, fixPrompt, splitCritique, type CritiqueIssue, type CritiqueScope } from "./critique";
import { capturePage, prepareImageFile, type ApiImage } from "./images";
import { useAssistant, type AiConfig, type ChatMessage } from "./state";

const SUGGESTIONS = [
  "Crée une page Contact avec un formulaire et une carte",
  "Rends la page d'accueil plus moderne et plus aérée",
  "Ajoute une section témoignages après le hero",
  "Écris le SEO (titre et description) de toutes les pages",
  "Crée une page Tarifs avec trois offres et une FAQ",
];

const TOOL_LABELS: Record<string, string> = {
  list_pages: "Liste des pages", read_page: "Lecture de la page", write_page: "Page modifiée", create_page: "Page créée",
  update_page: "Page mise à jour", delete_page: "Page supprimée", add_section: "Bloc ajouté", set_design_tokens: "Couleurs et polices",
  view_page: "Vérification visuelle",
};

export function AssistantPanel() {
  const config = useAssistant((s) => s.config);
  const projectId = useEditor((s) => s.project?.id ?? null);

  useEffect(() => {
    const a = useAssistant.getState();
    if (a.projectId !== projectId) a.set({ projectId, messages: [], history: [] });
    void fetch("/api/ai/config").then((r) => r.json()).then((c: AiConfig) => useAssistant.getState().set({ config: c })).catch(() => {});
  }, [projectId]);

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="assistant-panel">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#f4a37a] to-[#d97757] text-white"><Sparkles className="size-4" /></span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-sm font-semibold">Claude</p>
          <p className="truncate text-2xs text-muted">{config?.configured ? `Connecté · ${config.hint ?? "clé d'environnement"}` : "Assistant de création"}</p>
        </div>
        {config?.configured && <ChatMenu config={config} />}
      </div>
      {!config ? (
        <div className="flex flex-1 items-center justify-center text-muted"><Loader2 className="size-4 animate-spin" /></div>
      ) : config.configured ? (
        <Chat />
      ) : (
        <Connect config={config} />
      )}
    </div>
  );
}

function ChatMenu({ config }: { config: AiConfig }) {
  const disconnect = async () => {
    if (!window.confirm("Déconnecter Claude ? La clé enregistrée sur cet ordinateur sera supprimée.")) return;
    const c = (await fetch("/api/ai/config", { method: "DELETE" }).then((r) => r.json())) as AiConfig;
    useAssistant.getState().set({ config: c });
    if (c.configured) useEditor.getState().notify("La clé de la variable ANTHROPIC_API_KEY reste active", "info");
  };
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button size="icon" aria-label="Options de l'assistant"><MoreHorizontal className="size-4" /></Button>
      </MenuTrigger>
      <MenuContent align="end">
        <MenuItem onSelect={() => useAssistant.getState().reset()}><RotateCcw className="size-3" /> Nouvelle conversation</MenuItem>
        <MenuSeparator />
        <MenuItem danger disabled={config.source !== "file"} onSelect={() => void disconnect()}><LogOut className="size-3" /> Déconnecter</MenuItem>
      </MenuContent>
    </Menu>
  );
}

// ------------------------------------------------------------------ connect

function Connect({ config }: { config: AiConfig }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apiKey: key.trim() }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.issues?.[0] ?? data.error ?? "Connexion impossible");
      setKey("");
      useAssistant.getState().set({ config: { ...config, ...data } });
      useEditor.getState().notify("Claude est connecté", "ok");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex-1 overflow-auto p-4">
      <h2 className="text-base font-semibold leading-snug">Connecte Claude à ton site</h2>
      <p className="mt-1.5 text-xs leading-relaxed text-fg-2">
        Décris ce que tu veux (« crée une page Tarifs », « rends le hero plus impactant ») : Claude crée les pages et écrit le code
        directement dans l'éditeur. Tout reste annulable avec Ctrl+Z.
      </p>

      <div className="mt-4 rounded-xl border border-line p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold"><KeyRound className="size-3.5 text-accent" /> Avec une clé API Anthropic</p>
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-2xs leading-relaxed text-fg-2">
          <li>Ouvre la <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">console Anthropic <ExternalLink className="size-2.5" /></a> et crée une clé.</li>
          <li>Colle-la ici puis clique sur Connecter.</li>
        </ol>
        <form className="mt-3 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (key.trim()) void connect(); }}>
          <TextInput type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-ant-…" aria-label="Clé API Anthropic" className="h-9 font-mono" data-testid="api-key" onKeyDown={(e) => e.stopPropagation()} />
          {error && <p className="text-2xs text-danger" role="alert">{error}</p>}
          <Button variant="primary" type="submit" disabled={!key.trim() || busy} className="h-9" data-testid="connect-claude">
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Connecter
          </Button>
        </form>
        <p className="mt-2 text-[10px] leading-relaxed text-muted">
          La clé est vérifiée puis enregistrée uniquement sur cet ordinateur (dossier de données StudioFlow, accès restreint). Elle n'est jamais
          envoyée au navigateur, ni mise dans tes projets ou tes exports. L'usage est facturé sur ton compte de la console Anthropic.
        </p>
      </div>

      <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold"><Terminal className="size-3.5 text-accent" /> Avec ton abonnement Claude (Pro / Max)</p>
        <p className="mt-1.5 text-2xs leading-relaxed text-fg-2">
          Un abonnement claude.ai ne peut pas être branché directement dans une autre application. Utilise plutôt <b>Claude Code</b>, inclus
          dans ton abonnement : connecte-lui StudioFlow une fois avec cette commande, puis demande-lui de modifier ton site. L'éditeur se met à
          jour tout seul.
        </p>
        <CopyCommand command={config.mcpCommand} />
      </div>
    </div>
  );
}

function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex items-start gap-1 rounded-lg bg-navy p-2 font-mono text-[10px] leading-relaxed text-white/90">
      <code className="min-w-0 flex-1 break-all">{command}</code>
      <button type="button" aria-label="Copier la commande" title="Copier" className="rounded p-1 text-white/60 hover:bg-navy-2 hover:text-white"
        onClick={() => void navigator.clipboard?.writeText(command).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
        {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ chat

let nextId = 1;

const MAX_ATTACHED_TILES = 8;
/** Server limit is 60 MB; keep a margin for the JSON envelope. */
const MAX_REQUEST_CHARS = 55 * 1024 * 1024;

export interface Attachment { id: number; name: string; preview: string; tiles: ApiImage[] }

type ChatEventLine =
  | { type: "text"; text: string } | { type: "tool"; name: string; ok: boolean; summary: string }
  | { type: "project"; project: unknown } | { type: "capture"; requests: Array<{ toolUseId: string; pageId: string; viewport: string }> }
  | { type: "done"; history: unknown[]; pending?: unknown[] } | { type: "error"; message: string };

const dataUrl = (img: ApiImage) => `data:${img.media_type};base64,${img.data}`;

interface SendOptions { mode?: "build" | "critique"; label?: string }

function startCritique(scope: CritiqueScope) {
  void send(critiquePrompt(scope), [], {
    mode: "critique",
    label: scope.kind === "page" ? `Critique design · page « ${scope.pageName} »` : "Critique design · tout le site",
  });
}

function currentPageScope(): CritiqueScope {
  const ed = useEditor.getState();
  return { kind: "page", pageName: ed.project?.pages.find((p) => p.id === ed.pageId)?.name ?? "Accueil" };
}

const fixIssues = (issues: CritiqueIssue[]) =>
  void send(fixPrompt(issues), [], { label: issues.length > 1 ? `Corriger ${issues.length} points de la critique` : `Corriger : ${issues[0]!.title}` });

async function send(text: string, attachments: Attachment[] = [], opts: SendOptions = {}) {
  const mode = opts.mode ?? "build";
  const a = useAssistant.getState();
  const ed = useEditor.getState();
  const message = text.trim() || (attachments.length ? "Reproduis ce design sur une nouvelle page, le plus fidèlement possible." : "");
  if (a.busy || !ed.project || !message) return;
  const controller = new AbortController();
  const userMsg: ChatMessage = { id: nextId++, role: "user", text: message, ...(opts.label ? { label: opts.label } : {}), tools: [], images: attachments.map((x) => x.preview) };
  const reply: ChatMessage = { id: nextId++, role: "assistant", text: "", tools: [] };
  a.set({ messages: [...a.messages, userMsg, reply], busy: true, abort: controller });
  const runKey = `ai:${reply.id}`;
  const pagesBefore = new Set(ed.project.pages.map((p) => p.id));

  const apply = (next: Project) => {
    const s = useEditor.getState();
    s.commit("Assistant Claude", (draft) => {
      const target = draft as unknown as Record<string, unknown>;
      for (const [k, v] of Object.entries(next)) if (k !== "updatedAt") target[k] = v;
    }, { coalesce: runKey, coalesceMs: 30 * 60_000 });
    const created = next.pages.filter((p) => !pagesBefore.has(p.id));
    const last = created[created.length - 1];
    if (last && useEditor.getState().pageId !== last.id) useEditor.getState().setPage(last.id);
    for (const p of created) pagesBefore.add(p.id);
  };

  /** One request; returns the screenshots Claude asked for, if the turn paused for them. */
  const round = async (payload: Record<string, unknown>) => {
    const s = useEditor.getState();
    const bodyText = JSON.stringify({ project: s.project, pageId: s.pageId, selection: s.selection, history: useAssistant.getState().history, mode, ...payload });
    if (bodyText.length > MAX_REQUEST_CHARS) throw new Error("Conversation trop lourde (images) : commence une nouvelle conversation depuis le menu ⋯.");
    const res = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal, body: bodyText });
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) void fetch("/api/ai/config").then((r) => r.json()).then((c) => useAssistant.getState().set({ config: c }));
      throw new Error(data.error ?? `Erreur ${res.status}`);
    }
    let requests: Extract<ChatEventLine, { type: "capture" }>["requests"] = [];
    let pending: unknown[] = [];
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const e = JSON.parse(line) as ChatEventLine;
        const st = useAssistant.getState();
        if (e.type === "text") st.update(reply.id, (m) => ({ ...m, text: m.text + e.text }));
        else if (e.type === "tool") st.update(reply.id, (m) => ({ ...m, tools: [...m.tools, { name: e.name, ok: e.ok, summary: e.summary }] }));
        else if (e.type === "project") apply(loadProject(e.project));
        else if (e.type === "capture") requests = e.requests;
        else if (e.type === "done") { st.set({ history: e.history }); pending = e.pending ?? []; }
        else if (e.type === "error") st.update(reply.id, (m) => ({ ...m, error: e.message }));
      }
    }
    return { requests, pending };
  };

  try {
    let next = await round({ message, attachments: attachments.flatMap((x) => x.tiles) });
    for (let i = 0; next.requests.length && i < 20 && !controller.signal.aborted; i++) {
      const captures = [];
      for (const r of next.requests) {
        try {
          const shot = await capturePage(r.pageId, r.viewport);
          captures.push({ tool_use_id: r.toolUseId, images: shot.images, width: shot.width, truncated: shot.truncated });
          const preview = shot.images[0] ? dataUrl(shot.images[0]) : undefined;
          // Show what Claude saw on the matching "view_page" chip.
          useAssistant.getState().update(reply.id, (m) => {
            const tools = [...m.tools];
            const idx = tools.findIndex((t) => t.name === "view_page" && t.ok && !t.images);
            if (idx >= 0 && preview) tools[idx] = { ...tools[idx]!, images: [preview] };
            return { ...m, tools };
          });
        } catch (err) {
          captures.push({ tool_use_id: r.toolUseId, images: [], error: `Capture impossible : ${err instanceof Error ? err.message : String(err)}`.slice(0, 480) });
        }
      }
      next = await round({ resume: { results: next.pending, captures } });
    }
  } catch (e) {
    if (!controller.signal.aborted) useAssistant.getState().update(reply.id, (m) => ({ ...m, error: e instanceof Error ? e.message : String(e) }));
    else useAssistant.getState().update(reply.id, (m) => ({ ...m, error: "Interrompu." }));
  } finally {
    useAssistant.getState().set({ busy: false, abort: null });
  }
}

function Chat() {
  const messages = useAssistant((s) => s.messages);
  const busy = useAssistant((s) => s.busy);
  const selection = useEditor((s) => s.selection.length);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const addFiles = async (list: Iterable<File>) => {
    for (const file of list) {
      if (!file.type.startsWith("image/")) continue;
      try {
        const used = files.reduce((n, f) => n + f.tiles.length, 0);
        if (used >= MAX_ATTACHED_TILES) throw new Error("Trop d'images pour un seul message");
        const t = await prepareImageFile(file, Math.min(3, MAX_ATTACHED_TILES - used));
        const preview = t.images[0] ? dataUrl(t.images[0]) : "";
        setFiles((prev) => [...prev, { id: nextId++, name: file.name || "image", preview, tiles: t.images }]);
      } catch (e) {
        useEditor.getState().notify(e instanceof Error ? e.message : String(e), "error");
      }
    }
  };

  const submit = () => {
    if ((!text.trim() && !files.length) || busy) return;
    void send(text, files);
    setText("");
    setFiles([]);
  };

  return (
    <>
      <div className="flex-1 overflow-auto px-4 py-3" data-testid="chat-log">
        {messages.length === 0 ? (
          <div className="flex flex-col gap-2 pt-2">
            <p className="text-xs font-medium">Que veux-tu construire ?</p>
            <p className="text-2xs text-muted">Claude voit tes pages, la page affichée et l'élément sélectionné, et peut regarder le rendu pour corriger son travail.</p>
            <button type="button" data-testid="reference-image" onClick={() => fileInput.current?.click()}
              className="mt-2 flex items-center gap-2.5 rounded-xl border border-dashed border-accent/50 bg-accent-soft/60 px-3 py-2.5 text-left transition-colors hover:bg-accent-soft">
              <ImagePlus className="size-4 shrink-0 text-accent" />
              <span className="text-2xs leading-snug"><b className="font-semibold text-fg">Reproduire un site depuis une image</b><br /><span className="text-fg-2">Dépose une capture ou une maquette : Claude la transforme en page modifiable.</span></span>
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" data-testid="critique-page" onClick={() => startCritique(currentPageScope())}
                className="flex items-center gap-2 rounded-xl border border-line px-2.5 py-2 text-left transition-colors hover:border-accent/50 hover:bg-accent-soft">
                <ScanEye className="size-4 shrink-0 text-accent" />
                <span className="text-2xs leading-snug"><b className="font-semibold">Critique design</b><br /><span className="text-fg-2">de cette page</span></span>
              </button>
              <button type="button" data-testid="critique-site" onClick={() => startCritique({ kind: "site" })}
                className="flex items-center gap-2 rounded-xl border border-line px-2.5 py-2 text-left transition-colors hover:border-accent/50 hover:bg-accent-soft">
                <Globe className="size-4 shrink-0 text-accent" />
                <span className="text-2xs leading-snug"><b className="font-semibold">Critique design</b><br /><span className="text-fg-2">de tout le site</span></span>
              </button>
            </div>
            <div className="mt-1 flex flex-col gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => void send(s)} className="rounded-lg border border-line px-3 py-2 text-left text-2xs text-fg-2 transition-colors hover:border-accent/50 hover:bg-accent-soft hover:text-fg">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((m) => <Bubble key={m.id} m={m} live={busy && m.id === messages[messages.length - 1]?.id} />)}
          </div>
        )}
        <div ref={end} />
      </div>
      <form
        className="border-t border-line p-3"
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragOver(true); } }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setDragOver(false); void addFiles(e.dataTransfer.files); } }}
      >
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden data-testid="chat-file"
          onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} />
        <div className={cn("rounded-xl border border-line-strong bg-panel focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15", dragOver && "border-accent bg-accent-soft")}>
          {files.length > 0 && (
            <div className="flex flex-wrap gap-1.5 px-2 pt-2" data-testid="chat-attachments">
              {files.map((f) => (
                <div key={f.id} className="group relative size-12 overflow-hidden rounded-lg border border-line" title={f.name}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.preview} alt={f.name} className="size-full object-cover object-top" />
                  <button type="button" aria-label={`Retirer ${f.name}`} onClick={() => setFiles((prev) => prev.filter((x) => x.id !== f.id))}
                    className="absolute right-0.5 top-0.5 flex size-4 items-center justify-center rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100">
                    <X className="size-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <textarea
            onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); void addFiles(e.clipboardData.files); } }}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
            }}
            rows={3}
            placeholder={files.length ? "Précise ce que tu veux (facultatif)…" : selection ? "Que faire avec l'élément sélectionné ?" : "Décris ce que tu veux, ou colle une image…"}
            aria-label="Message pour Claude"
            data-testid="chat-input"
            className="block w-full resize-none rounded-xl bg-transparent px-3 pt-2.5 text-xs outline-none placeholder:text-muted"
          />
          <div className="flex items-center justify-between px-2 pb-2">
            <div className="flex items-center gap-1">
              <Button size="icon" type="button" aria-label="Joindre une image" title="Joindre une image (capture d'un site, maquette)" onClick={() => fileInput.current?.click()} className="rounded-lg">
                <Paperclip className="size-3.5" />
              </Button>
              <Menu>
                <MenuTrigger asChild>
                  <Button size="icon" type="button" aria-label="Critique design" title="Critique design : Claude regarde le rendu et liste ce qu'il faut améliorer" disabled={busy} className="rounded-lg" data-testid="critique-menu">
                    <ScanEye className="size-3.5" />
                  </Button>
                </MenuTrigger>
                <MenuContent align="start">
                  <MenuItem onSelect={() => startCritique(currentPageScope())}><FileSearch className="size-3" /> Critiquer cette page</MenuItem>
                  <MenuItem onSelect={() => startCritique({ kind: "site" })}><Globe className="size-3" /> Critiquer tout le site</MenuItem>
                </MenuContent>
              </Menu>
              <span className="text-[10px] text-muted">Entrée : envoyer</span>
            </div>
            {busy ? (
              <Button size="icon" variant="subtle" aria-label="Arrêter" onClick={() => useAssistant.getState().abort?.abort()} className="rounded-lg"><Square className="size-3 fill-current" /></Button>
            ) : (
              <Button size="icon" variant="primary" type="submit" aria-label="Envoyer" disabled={!text.trim() && !files.length} className="rounded-lg"><ArrowUp className="size-4" /></Button>
            )}
          </div>
        </div>
      </form>
    </>
  );
}

function AssistantText({ text, live }: { text: string; live: boolean }) {
  const busy = useAssistant((s) => s.busy);
  const { prose, issues, pending } = splitCritique(text);
  return (
    <>
      {prose && <Markdown text={prose} />}
      {pending && live && <p className="text-2xs text-muted">Rédaction de la liste des problèmes…</p>}
      {issues && issues.length > 0 && <CritiqueCards issues={issues} disabled={busy} onFix={fixIssues} />}
    </>
  );
}

function Bubble({ m, live }: { m: ChatMessage; live: boolean }) {
  if (m.role === "user") {
    return (
      <div className="ml-6 flex flex-col items-end gap-1 self-end">
        {!!m.images?.length && (
          <div className="flex flex-wrap justify-end gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {m.images.map((src, i) => <img key={i} src={src} alt="Image jointe" className="h-16 max-w-28 rounded-lg border border-line object-cover object-top" />)}
          </div>
        )}
        <div className="whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-3 py-2 text-xs text-white" title={m.label ? m.text : undefined}>
          {m.label ? <span className="inline-flex items-center gap-1.5">{m.label.startsWith("Critique") ? <ScanEye className="size-3.5" /> : null}{m.label}</span> : m.text}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      {m.tools.length > 0 && (
        <div className="flex flex-col gap-1">
          {m.tools.map((t, i) => (
            <div key={i} className={cn("flex items-start gap-1.5 rounded-lg border px-2 py-1 text-[10px]", t.ok ? "border-line bg-panel-2 text-fg-2" : "border-warn/30 bg-amber-50 text-warn")} title={t.summary}>
              {t.ok ? <Check className="mt-px size-3 shrink-0 text-ok" /> : <X className="mt-px size-3 shrink-0" />}
              <span className="min-w-0 flex-1"><b className="font-medium">{TOOL_LABELS[t.name] ?? t.name}</b>{t.ok && t.name !== "read_page" && t.name !== "list_pages" ? <span className="text-muted"> · {t.summary.replace(/,? id [\w-]+/, "")}</span> : !t.ok ? ` · ${t.summary}` : null}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {t.images?.[0] && <img src={t.images[0]} alt="Ce que Claude a vu" className="mt-1 max-h-24 w-full rounded border border-line object-cover object-top" />}</span>
            </div>
          ))}
        </div>
      )}
      {m.text && <AssistantText text={m.text} live={live} />}
      {live && <p className="flex items-center gap-1.5 text-2xs text-muted"><Loader2 className="size-3 animate-spin" /> Claude travaille…</p>}
      {m.error && <p className="rounded-lg bg-red-50 px-2 py-1.5 text-2xs text-danger" role="alert">{m.error}</p>}
    </div>
  );
}
