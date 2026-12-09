"use client";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { Check, Copy, Link2, Loader2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, TextInput } from "@/components/ui/field";

interface Invite { id: string; role: Role; name?: string; createdAt: string; expiresAt: string }

/** Admins: create single-use invitation links and revoke pending ones. */
export function InvitesManager() {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [form, setForm] = useState({ name: "", role: "editor", days: "7" });
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = () => void fetch("/api/invites", { cache: "no-store" }).then((r) => r.json()).then((d) => setInvites(d.invites ?? []));
  useEffect(load, []);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/invites", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name || undefined, role: form.role, days: Number(form.days) }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.issues?.[0] ?? d.error ?? `Erreur ${res.status}`);
      setLink(`${window.location.origin}/invitation/${d.token}`);
      setCopied(false);
      setForm({ ...form, name: "" });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch { /* the field stays selectable */ }
  };

  return (
    <section className="rounded-xl border border-line bg-panel p-4" data-testid="invites">
      <p className="flex items-center gap-1.5 text-sm font-semibold"><Link2 className="size-4 text-accent" /> Inviter par lien</p>
      <p className="mt-1 text-2xs text-muted">La personne choisit elle-même son identifiant et son mot de passe. Le lien ne sert qu'une fois.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <TextInput className="h-9 text-sm" placeholder="Nom (facultatif)" aria-label="Nom de la personne invitée" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="invite-for" />
        <Select className="h-9 text-sm" aria-label="Rôle de la personne invitée" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
          <option value="editor">Éditeur</option>
          <option value="admin">Administrateur</option>
          <option value="client">Client</option>
        </Select>
        <Select className="h-9 text-sm" aria-label="Validité du lien" value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })}>
          <option value="1">Valable 1 jour</option>
          <option value="7">Valable 7 jours</option>
          <option value="30">Valable 30 jours</option>
        </Select>
        <Button variant="primary" className="h-9 px-4" disabled={busy} onClick={() => void create()} data-testid="create-invite">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />} Créer un lien
        </Button>
      </div>
      {error && <p className="mt-2 text-2xs text-danger" role="alert">{error}</p>}
      {link && (
        <div className="mt-3 rounded-lg border border-accent/30 bg-accent/5 p-3">
          <p className="mb-1.5 text-2xs font-medium">Envoie ce lien à la personne (il ne sera plus affiché ensuite) :</p>
          <div className="flex gap-2">
            <TextInput readOnly value={link} className="h-8 flex-1 font-mono text-2xs" onFocus={(e) => e.target.select()} aria-label="Lien d'invitation" data-testid="invite-link" />
            <Button size="sm" variant="outline" className="h-8" onClick={() => void copy()}>
              {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />} {copied ? "Copié" : "Copier"}
            </Button>
          </div>
        </div>
      )}
      {invites.length > 0 && (
        <ul className="mt-3 flex flex-col divide-y divide-line rounded-lg border border-line" data-testid="invites-list">
          {invites.map((i) => (
            <li key={i.id} className="flex items-center gap-3 px-3 py-2 text-xs">
              <span className="min-w-0 flex-1 truncate">
                {i.name || "Invitation"} · {ROLE_LABELS[i.role]}
                <span className="text-muted"> · expire le {new Date(i.expiresAt).toLocaleDateString("fr-FR")}</span>
              </span>
              <Button size="icon" title="Révoquer" aria-label={`Révoquer l'invitation ${i.name ?? ""}`}
                onClick={() => void fetch(`/api/invites/${i.id}`, { method: "DELETE" }).then(load)}>
                <Trash2 className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
