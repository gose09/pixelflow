"use client";
import { loadProject, type Project } from "@studioflow/core";
import { ArrowUp, Check, Copy, ExternalLink, KeyRound, Loader2, LogOut, MoreHorizontal, RotateCcw, Sparkles, Square, Terminal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { useEditor } from "../store";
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

async function send(text: string) {
  const a = useAssistant.getState();
  const ed = useEditor.getState();
  if (a.busy || !ed.project || !text.trim()) return;
  const controller = new AbortController();
  const userMsg: ChatMessage = { id: nextId++, role: "user", text: text.trim(), tools: [] };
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

  try {
    const res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({ project: ed.project, pageId: ed.pageId, selection: ed.selection, history: a.history, message: userMsg.text }),
    });
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) void fetch("/api/ai/config").then((r) => r.json()).then((c) => useAssistant.getState().set({ config: c }));
      throw new Error(data.error ?? `Erreur ${res.status}`);
    }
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
        const e = JSON.parse(line) as
          | { type: "text"; text: string } | { type: "tool"; name: string; ok: boolean; summary: string }
          | { type: "project"; project: unknown } | { type: "done"; history: unknown[] } | { type: "error"; message: string };
        const st = useAssistant.getState();
        if (e.type === "text") st.update(reply.id, (m) => ({ ...m, text: m.text + e.text }));
        else if (e.type === "tool") st.update(reply.id, (m) => ({ ...m, tools: [...m.tools, { name: e.name, ok: e.ok, summary: e.summary }] }));
        else if (e.type === "project") apply(loadProject(e.project));
        else if (e.type === "done") st.set({ history: e.history });
        else if (e.type === "error") st.update(reply.id, (m) => ({ ...m, error: e.message }));
      }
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
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const submit = () => {
    if (!text.trim() || busy) return;
    void send(text);
    setText("");
  };

  return (
    <>
      <div className="flex-1 overflow-auto px-4 py-3" data-testid="chat-log">
        {messages.length === 0 ? (
          <div className="flex flex-col gap-2 pt-2">
            <p className="text-xs font-medium">Que veux-tu construire ?</p>
            <p className="text-2xs text-muted">Claude voit tes pages, la page affichée et l'élément sélectionné.</p>
            <div className="mt-2 flex flex-col gap-1.5">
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
      <form className="border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="rounded-xl border border-line-strong bg-panel focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
            }}
            rows={3}
            placeholder={selection ? "Que faire avec l'élément sélectionné ?" : "Décris ce que tu veux…"}
            aria-label="Message pour Claude"
            data-testid="chat-input"
            className="block w-full resize-none rounded-xl bg-transparent px-3 pt-2.5 text-xs outline-none placeholder:text-muted"
          />
          <div className="flex items-center justify-between px-2 pb-2">
            <span className="text-[10px] text-muted">Entrée : envoyer · Maj+Entrée : ligne</span>
            {busy ? (
              <Button size="icon" variant="subtle" aria-label="Arrêter" onClick={() => useAssistant.getState().abort?.abort()} className="rounded-lg"><Square className="size-3 fill-current" /></Button>
            ) : (
              <Button size="icon" variant="primary" type="submit" aria-label="Envoyer" disabled={!text.trim()} className="rounded-lg"><ArrowUp className="size-4" /></Button>
            )}
          </div>
        </div>
      </form>
    </>
  );
}

function Bubble({ m, live }: { m: ChatMessage; live: boolean }) {
  if (m.role === "user") {
    return <div className="ml-6 self-end whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-3 py-2 text-xs text-white">{m.text}</div>;
  }
  return (
    <div className="flex flex-col gap-1.5">
      {m.tools.length > 0 && (
        <div className="flex flex-col gap-1">
          {m.tools.map((t, i) => (
            <div key={i} className={cn("flex items-start gap-1.5 rounded-lg border px-2 py-1 text-[10px]", t.ok ? "border-line bg-panel-2 text-fg-2" : "border-warn/30 bg-amber-50 text-warn")} title={t.summary}>
              {t.ok ? <Check className="mt-px size-3 shrink-0 text-ok" /> : <X className="mt-px size-3 shrink-0" />}
              <span className="min-w-0"><b className="font-medium">{TOOL_LABELS[t.name] ?? t.name}</b>{t.ok && t.name !== "read_page" && t.name !== "list_pages" ? <span className="text-muted"> · {t.summary.replace(/,? id [\w-]+/, "")}</span> : !t.ok ? ` · ${t.summary}` : null}</span>
            </div>
          ))}
        </div>
      )}
      {m.text && <div className="whitespace-pre-wrap text-xs leading-relaxed text-fg">{m.text}</div>}
      {live && <p className="flex items-center gap-1.5 text-2xs text-muted"><Loader2 className="size-3 animate-spin" /> Claude travaille…</p>}
      {m.error && <p className="rounded-lg bg-red-50 px-2 py-1.5 text-2xs text-danger" role="alert">{m.error}</p>}
    </div>
  );
}
