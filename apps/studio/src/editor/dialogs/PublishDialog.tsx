"use client";
import { CheckCircle2, ExternalLink, Loader2, Rocket, ShieldAlert, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select, TextInput } from "@/components/ui/field";
import { useEditor } from "../store";

interface SftpPublic { host: string; port: number; username: string; remoteDir: string; siteUrl?: string; hostKey?: string; hasPassword: boolean; hasKey: boolean }
interface Last { at: string; by: string; ok: boolean; uploaded: number; removed: number; error?: string }
type Msg = { kind: "ok" | "error" | "warn"; text: string; fingerprint?: string } | null;

const EMPTY = { host: "", port: "22", username: "", remoteDir: "www", siteUrl: "", auth: "password" as "password" | "key", password: "", privateKey: "", passphrase: "" };

/**
 * Publish the site (HTML + CSS) to the client's hosting over SFTP. Secrets are sent once
 * and stay on the server (lib/server/publish.ts).
 */
export function PublishDialog({ open, onOpenChange, flush }: { open: boolean; onOpenChange: (o: boolean) => void; flush: () => Promise<void> }) {
  const projectId = useEditor((s) => s.project?.id);
  const [saved, setSaved] = useState<SftpPublic | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "test" | "publish">(null);
  const [msg, setMsg] = useState<Msg>(null);
  const api = `/api/projects/${projectId}/publish`;

  useEffect(() => {
    if (!open || !projectId) return;
    setMsg(null);
    void fetch(api).then(async (r) => {
      const d = await r.json();
      if (!r.ok) return setMsg({ kind: "error", text: d.error ?? "Chargement impossible" });
      setSaved(d.sftp);
      setLast(d.last);
      setEditing(!d.sftp);
      if (d.sftp) setForm({ ...EMPTY, ...d.sftp, port: String(d.sftp.port), siteUrl: d.sftp.siteUrl ?? "", auth: d.sftp.hasKey ? "key" : "password" });
    });
  }, [open, projectId, api]);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const call = async (method: string, body: unknown) => {
    const r = await fetch(api, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { ok: r.ok, data: await r.json().catch(() => ({})) };
  };

  const save = async () => {
    setBusy("save");
    setMsg(null);
    const body: Record<string, unknown> = {
      host: form.host, port: Number(form.port) || 22, username: form.username, remoteDir: form.remoteDir, siteUrl: form.siteUrl,
    };
    // Empty secret fields keep what the server already has.
    if (form.auth === "password") {
      if (form.password) body.password = form.password;
      if (saved?.hasKey) body.privateKey = "";
    } else {
      if (form.privateKey) body.privateKey = form.privateKey;
      if (form.passphrase) body.passphrase = form.passphrase;
      if (saved?.hasPassword) body.password = "";
    }
    const { ok, data } = await call("PUT", body);
    setBusy(null);
    if (!ok) return setMsg({ kind: "error", text: data.error ?? data.issues?.[0] ?? "Enregistrement impossible" });
    setSaved(data.sftp);
    setForm((f) => ({ ...f, password: "", privateKey: "", passphrase: "" }));
    setEditing(false);
    await test(false);
  };

  const test = async (trust: boolean) => {
    setBusy("test");
    const { ok, data } = await call("POST", { action: "test", trust });
    setBusy(null);
    if (!ok) return setMsg({ kind: data.code === "hostkey-changed" ? "warn" : "error", text: data.error ?? "Connexion impossible", fingerprint: data.fingerprint });
    setSaved((s) => (s ? { ...s, hostKey: data.fingerprint } : s));
    setMsg({ kind: "ok", text: `Connexion réussie.${data.pinned ? ` Empreinte du serveur enregistrée : ${data.fingerprint}` : ""}` });
  };

  const publish = async () => {
    setBusy("publish");
    setMsg(null);
    await flush();
    const { ok, data } = await call("POST", { action: "publish" });
    setBusy(null);
    if (!ok) {
      setMsg({ kind: data.code === "hostkey-changed" ? "warn" : "error", text: data.error ?? "Publication impossible", fingerprint: data.fingerprint });
    } else {
      setLast(data.result);
      setMsg({ kind: "ok", text: `Site publié : ${data.result.uploaded} fichier${data.result.uploaded > 1 ? "s" : ""} envoyé${data.result.uploaded > 1 ? "s" : ""}${data.result.removed ? `, ${data.result.removed} ancien${data.result.removed > 1 ? "s" : ""} supprimé${data.result.removed > 1 ? "s" : ""}` : ""}.` });
    }
    void fetch(api).then(async (r) => r.ok && setLast((await r.json()).last));
  };

  const ready = !!saved && !editing;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Publier le site" className="w-[min(600px,calc(100vw-32px))]"
      description="Envoie le site (HTML + CSS, sans dépendance) chez l’hébergeur de votre client, par SFTP.">
      <div className="flex flex-col gap-4 text-xs" data-testid="publish-dialog">
        {ready && saved && (
          <div className="flex items-center gap-3 rounded-lg border border-line p-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{saved.username}@{saved.host}{saved.port !== 22 ? `:${saved.port}` : ""}</p>
              <p className="truncate text-2xs text-muted">Dossier : <span className="font-mono">{saved.remoteDir}</span>{saved.siteUrl ? ` · ${saved.siteUrl}` : ""}</p>
              {saved.hostKey && <p className="truncate text-2xs text-muted" title={saved.hostKey}>Empreinte : <span className="font-mono">{saved.hostKey.startsWith("SHA256:") ? saved.hostKey : `SHA256:${saved.hostKey}`}</span></p>}
            </div>
            <Button variant="outline" className="h-7" onClick={() => { setEditing(true); setMsg(null); }}>Modifier</Button>
            <Button variant="outline" className="h-7" disabled={!!busy} onClick={() => void test(false)} data-testid="publish-test">
              {busy === "test" && <Loader2 className="size-3.5 animate-spin" />} Tester
            </Button>
          </div>
        )}

        {editing && (
          <div className="grid grid-cols-[110px_1fr] items-center gap-x-3 gap-y-2">
            <label htmlFor="sftp-host">Serveur</label>
            <div className="flex gap-2">
              <TextInput id="sftp-host" value={form.host} onChange={set("host")} placeholder="ftp.cluster0XX.hosting.ovh.net" className="h-8 flex-1" data-testid="sftp-host" />
              <TextInput aria-label="Port" value={form.port} onChange={set("port")} className="h-8 w-16" inputMode="numeric" data-testid="sftp-port" />
            </div>
            <label htmlFor="sftp-user">Identifiant</label>
            <TextInput id="sftp-user" value={form.username} onChange={set("username")} className="h-8" autoComplete="off" data-testid="sftp-user" />
            <label htmlFor="sftp-auth">Authentification</label>
            <Select id="sftp-auth" value={form.auth} onChange={set("auth")} className="h-8">
              <option value="password">Mot de passe</option>
              <option value="key">Clé privée SSH</option>
            </Select>
            {form.auth === "password" ? (
              <>
                <label htmlFor="sftp-pass">Mot de passe</label>
                <TextInput id="sftp-pass" type="password" value={form.password} onChange={set("password")} className="h-8" autoComplete="new-password"
                  placeholder={saved?.hasPassword ? "•••••••• (inchangé)" : ""} data-testid="sftp-password" />
              </>
            ) : (
              <>
                <label htmlFor="sftp-key" className="self-start pt-1.5">Clé privée</label>
                <textarea id="sftp-key" value={form.privateKey} onChange={set("privateKey")} rows={4} spellCheck={false}
                  placeholder={saved?.hasKey ? "(clé enregistrée, inchangée)" : "-----BEGIN OPENSSH PRIVATE KEY-----"}
                  className="rounded-md border border-line bg-panel-2 px-2 py-1.5 font-mono text-2xs outline-none focus:border-accent" />
                <label htmlFor="sftp-pp">Phrase secrète</label>
                <TextInput id="sftp-pp" type="password" value={form.passphrase} onChange={set("passphrase")} className="h-8" placeholder="(facultatif)" autoComplete="new-password" />
              </>
            )}
            <label htmlFor="sftp-dir">Dossier du site</label>
            <TextInput id="sftp-dir" value={form.remoteDir} onChange={set("remoteDir")} placeholder="www" className="h-8 font-mono" data-testid="sftp-dir" />
            <label htmlFor="sftp-url">Adresse du site</label>
            <TextInput id="sftp-url" value={form.siteUrl} onChange={set("siteUrl")} placeholder="https://www.monclient.fr (facultatif)" className="h-8" />
            <p className="col-span-2 text-2xs text-muted">
              Les accès restent sur ce serveur (jamais renvoyés au navigateur). Chez OVH : Hébergements → FTP-SSH, dossier <span className="font-mono">www</span>.
              Seuls les fichiers envoyés par StudioFlow sont remplacés ou supprimés ensuite ; vos autres fichiers ne sont pas touchés.
            </p>
            <div className="col-span-2 flex justify-end gap-2">
              {saved && <Button variant="outline" className="h-8" onClick={() => setEditing(false)}>Annuler</Button>}
              <Button variant="primary" className="h-8" disabled={!!busy || !form.host || !form.username} onClick={() => void save()} data-testid="sftp-save">
                {busy === "save" && <Loader2 className="size-3.5 animate-spin" />} Enregistrer et tester
              </Button>
            </div>
          </div>
        )}

        {msg && (
          <div role="status" data-testid="publish-message"
            className={`flex gap-2 rounded-lg p-3 ${msg.kind === "ok" ? "bg-ok/10 text-ok" : msg.kind === "warn" ? "bg-warn/10 text-warn" : "bg-danger/10 text-danger"}`}>
            {msg.kind === "ok" ? <CheckCircle2 className="size-4 shrink-0" /> : msg.kind === "warn" ? <ShieldAlert className="size-4 shrink-0" /> : <XCircle className="size-4 shrink-0" />}
            <div className="min-w-0 flex-1 break-words">
              {msg.text}
              {msg.fingerprint && (
                <div className="mt-2 text-fg-2">
                  Nouvelle empreinte : <span className="font-mono">{msg.fingerprint}</span>
                  <Button variant="outline" className="ml-2 h-7" onClick={() => void test(true)}>J’ai vérifié, accepter</Button>
                </div>
              )}
            </div>
          </div>
        )}

        {ready && (
          <div className="flex items-center gap-3 border-t border-line pt-4">
            <div className="min-w-0 flex-1 text-2xs text-muted" data-testid="publish-last">
              {last
                ? last.ok
                  ? `Dernière publication : ${new Date(last.at).toLocaleString("fr-FR")} par ${last.by} (${last.uploaded} fichiers)`
                  : `Dernier essai en échec le ${new Date(last.at).toLocaleString("fr-FR")} : ${last.error ?? ""}`
                : "Jamais publié"}
            </div>
            {saved?.siteUrl && (
              <a href={saved.siteUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-accent hover:underline">
                Voir le site <ExternalLink className="size-3" />
              </a>
            )}
            <Button variant="primary" className="h-8" disabled={!!busy || !saved?.hostKey} onClick={() => void publish()} data-testid="publish-run"
              title={saved?.hostKey ? undefined : "Testez d’abord la connexion"}>
              {busy === "publish" ? <Loader2 className="size-3.5 animate-spin" /> : <Rocket className="size-3.5" />} Publier maintenant
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
