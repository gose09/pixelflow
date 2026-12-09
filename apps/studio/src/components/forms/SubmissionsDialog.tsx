"use client";
import { Download, Inbox, Loader2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextInput } from "@/components/ui/field";

export interface Submission { id: string; at: string; form: string; page?: string; fields: Record<string, string> }

/**
 * Answers sent by the site's forms (`/api/f/<projectId>`), newest first.
 * `canDelete`: project editors; `canConfigure`: the team (webhook).
 */
export function SubmissionsDialog({ projectId, open, onOpenChange, canDelete, canConfigure }: {
  projectId: string; open: boolean; onOpenChange: (o: boolean) => void; canDelete: boolean; canConfigure: boolean;
}) {
  const [subs, setSubs] = useState<Submission[] | null>(null);
  const [webhook, setWebhook] = useState("");
  const [savedHook, setSavedHook] = useState("");
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/projects/${projectId}/submissions`, { cache: "no-store" });
    const d = await r.json();
    if (!r.ok) return setMsg({ text: d.error ?? "Chargement impossible", error: true });
    setSubs(d.submissions);
    setWebhook(d.webhook ?? "");
    setSavedHook(d.webhook ?? "");
  }, [projectId]);

  useEffect(() => {
    if (open) { setMsg(null); void load(); }
  }, [open, load]);

  const remove = async (ids?: string[]) => {
    if (!ids && !window.confirm("Supprimer toutes les réponses ?")) return;
    await fetch(`/api/projects/${projectId}/submissions`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ids ? { ids } : {}) });
    void load();
  };

  const saveHook = async () => {
    const r = await fetch(`/api/projects/${projectId}/submissions`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ webhook: webhook.trim() || null }),
    });
    const d = await r.json();
    if (!r.ok) return setMsg({ text: d.error ?? "Enregistrement impossible", error: true });
    setSavedHook(d.webhook ?? "");
    setMsg({ text: d.webhook ? "Webhook enregistré : chaque réponse y sera aussi envoyée." : "Webhook retiré." });
  };

  const endpoint = typeof window === "undefined" ? "" : `${window.location.origin}/api/f/${projectId}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Réponses des formulaires" className="w-[min(760px,calc(100vw-32px))]"
      description="Les formulaires du site dont l’envoi est réglé sur « StudioFlow » arrivent ici.">
      <div className="flex flex-col gap-4 text-xs" data-testid="submissions-dialog">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted">{subs ? `${subs.length} réponse${subs.length > 1 ? "s" : ""}` : "Chargement…"}</span>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" className="h-7" disabled={!subs?.length} onClick={() => { window.location.href = `/api/projects/${projectId}/submissions?format=csv`; }}>
              <Download className="size-3.5" /> CSV (Excel)
            </Button>
            {canDelete && <Button variant="outline" className="h-7" disabled={!subs?.length} onClick={() => void remove()}><Trash2 className="size-3.5" /> Tout supprimer</Button>}
          </div>
        </div>

        {subs === null && !msg?.error && <Loader2 className="size-4 animate-spin text-muted" />}
        {subs?.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line p-8 text-center text-muted">
            <Inbox className="size-6" />
            <p>Aucune réponse pour l’instant.</p>
            <p className="text-2xs">Sélectionnez un formulaire dans l’éditeur et choisissez « Envoi : StudioFlow » dans ses propriétés.</p>
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {subs?.map((s) => (
            <li key={s.id} className="rounded-lg border border-line p-3" data-testid="submission">
              <div className="mb-2 flex items-center gap-2 text-2xs text-muted">
                <span className="rounded bg-panel-3 px-1.5 py-px font-medium text-fg-2">{s.form}</span>
                <span>{new Date(s.at).toLocaleString("fr-FR")}</span>
                {s.page && <span className="truncate">· {s.page}</span>}
                {canDelete && <button type="button" className="ml-auto rounded p-0.5 hover:bg-panel-3 hover:text-danger" aria-label="Supprimer cette réponse" onClick={() => void remove([s.id])}><Trash2 className="size-3" /></button>}
              </div>
              <dl className="grid grid-cols-[minmax(80px,max-content)_1fr] gap-x-3 gap-y-1">
                {Object.entries(s.fields).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="font-medium text-fg-2">{k}</dt>
                    <dd className="whitespace-pre-wrap break-words">{v}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>

        {canConfigure && (
          <div className="rounded-lg border border-line p-3">
            <p className="font-medium">Webhook (facultatif)</p>
            <p className="mb-2 text-2xs text-muted">Chaque réponse est aussi envoyée en JSON à cette adresse (Zapier, Make, n8n, Slack…).</p>
            <div className="flex gap-2">
              <TextInput value={webhook} onChange={(e) => setWebhook(e.target.value)} placeholder="https://hooks.exemple.com/…" className="h-8 flex-1" aria-label="Adresse du webhook" />
              <Button variant="primary" className="h-8" disabled={webhook.trim() === savedHook} onClick={() => void saveHook()}>Enregistrer</Button>
            </div>
            <p className="mt-2 text-2xs text-muted">Adresse d’envoi des formulaires : <code className="select-all font-mono">{endpoint}</code></p>
          </div>
        )}
        {msg && <p className={msg.error ? "text-2xs text-danger" : "text-2xs text-fg-2"} role="status">{msg.text}</p>}
      </div>
    </Dialog>
  );
}
