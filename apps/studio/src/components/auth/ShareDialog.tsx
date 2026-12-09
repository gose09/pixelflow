"use client";
import { Check, Copy, Globe, Link2, Loader2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select, TextInput } from "@/components/ui/field";
import { useAuth } from "@/lib/auth-client";
import { PROJECT_ROLES, PROJECT_ROLE_LABELS, type ProjectRole } from "@/lib/roles";

interface PublicLink { token: string; label?: string; createdAt: string; expiresAt: string | null }
interface ClientRow { id: string; name: string; username: string; color: string; access: ProjectRole | null }

/**
 * Share a project with client accounts: they watch the site live (`/voir/<id>`)
 * or edit it. Admins can also create an invitation link that shares the project.
 */
export function ShareDialog({ project, open, onOpenChange }: { project: { id: string; name: string }; open: boolean; onOpenChange: (o: boolean) => void }) {
  const me = useAuth((s) => s.status?.user);
  const authOn = useAuth((s) => s.status?.enabled);
  const [clients, setClients] = useState<ClientRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [invite, setInvite] = useState({ name: "", access: "viewer" as ProjectRole, link: "" });
  const [links, setLinks] = useState<PublicLink[] | null>(null);
  const [linkForm, setLinkForm] = useState({ label: "", days: "30" });
  const linkUrl = (t: string) => `${window.location.origin}/p/${t}`;
  const liveUrl = typeof window === "undefined" ? "" : `${window.location.origin}/voir/${project.id}`;

  useEffect(() => {
    if (!open) return;
    setError(null);
    setInvite({ name: "", access: "viewer", link: "" });
    void fetch(`/api/projects/${project.id}/public-links`).then(async (r) => (r.ok ? setLinks((await r.json()).links) : setLinks([])));
    void fetch(`/api/projects/${project.id}/access`).then(async (r) => {
      const d = await r.json();
      if (!r.ok) return setError(d.error ?? "Chargement impossible");
      setClients(d.clients);
    });
  }, [open, project.id]);

  const setAccess = async (userId: string, access: ProjectRole | null) => {
    const r = await fetch(`/api/projects/${project.id}/access`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, access }),
    });
    const d = await r.json();
    if (!r.ok) return setError(d.error ?? "Modification impossible");
    setClients(d.clients);
  };

  const copy = async (text: string, key: string) => {
    await navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  };

  const linkApi = async (method: "POST" | "DELETE", body: unknown) => {
    const r = await fetch(`/api/projects/${project.id}/public-links`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok) return setError(d.error ?? "Opération impossible");
    setLinks(d.links);
    if (d.link) void copy(linkUrl(d.link.token), d.link.token);
  };

  const createInvite = async () => {
    const r = await fetch("/api/invites", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "client", name: invite.name || undefined, days: 7, project: { id: project.id, access: invite.access } }),
    });
    const d = await r.json();
    if (!r.ok) return setError(d.error ?? "Invitation impossible");
    setInvite((i) => ({ ...i, link: `${window.location.origin}/invitation/${d.token}` }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={`Partager « ${project.name} »`}
      description="Vos clients voient le site en direct : chaque modification enregistrée apparaît aussitôt chez eux.">
      <div className="flex flex-col gap-5 text-xs" data-testid="share-dialog">
        <div>
          <p className="mb-1.5 font-medium">Lien de la vue en direct</p>
          <div className="flex gap-2">
            <TextInput readOnly value={liveUrl} className="h-8 flex-1 font-mono text-2xs" aria-label="Lien de la vue en direct" onFocus={(e) => e.currentTarget.select()} />
            <Button variant="outline" className="h-8" onClick={() => void copy(liveUrl, "live")}>
              {copied === "live" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} Copier
            </Button>
          </div>
          <p className="mt-1 text-2xs text-muted">Il faut un compte pour l’ouvrir : un compte « Client » ne voit que les projets partagés avec lui.</p>
        </div>

        <div className="rounded-lg border border-line p-3" data-testid="public-links">
          <p className="mb-0.5 flex items-center gap-1.5 font-medium"><Globe className="size-3.5" /> Lien d’aperçu public (sans compte)</p>
          <p className="mb-2 text-2xs text-muted">Toute personne qui a le lien voit le site en direct, sans pouvoir rien modifier. Idéal pour un prospect. Révocable à tout moment.</p>
          <div className="flex flex-wrap gap-2">
            <TextInput value={linkForm.label} onChange={(e) => setLinkForm({ ...linkForm, label: e.target.value })} placeholder="Pour qui ? (facultatif)" className="h-8 w-44" aria-label="Pour qui est ce lien" />
            <Select value={linkForm.days} onChange={(e) => setLinkForm({ ...linkForm, days: e.target.value })} className="w-36" aria-label="Durée du lien">
              <option value="7">7 jours</option>
              <option value="30">30 jours</option>
              <option value="90">3 mois</option>
              <option value="">Sans limite</option>
            </Select>
            <Button variant="primary" className="h-8" data-testid="public-link-create"
              onClick={() => void linkApi("POST", { label: linkForm.label || undefined, days: linkForm.days ? Number(linkForm.days) : null })}>
              Créer un lien
            </Button>
          </div>
          {links && links.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1.5">
              {links.map((l) => (
                <li key={l.token} className="flex items-center gap-2" data-testid="public-link">
                  <TextInput readOnly value={linkUrl(l.token)} className="h-7 flex-1 font-mono text-2xs" aria-label={`Lien public ${l.label ?? ""}`} onFocus={(e) => e.currentTarget.select()} />
                  <span className="w-32 truncate text-2xs text-muted" title={l.label}>{l.label ? `${l.label} · ` : ""}{l.expiresAt ? `jusqu’au ${new Date(l.expiresAt).toLocaleDateString("fr-FR")}` : "sans limite"}</span>
                  <button type="button" className="rounded p-1 text-muted hover:bg-panel-3 hover:text-fg" aria-label="Copier le lien" onClick={() => void copy(linkUrl(l.token), l.token)}>
                    {copied === l.token ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  </button>
                  <button type="button" className="rounded p-1 text-muted hover:bg-panel-3 hover:text-danger" aria-label="Révoquer le lien" data-testid="public-link-revoke"
                    onClick={() => void linkApi("DELETE", { token: l.token })}>
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!authOn && <p className="rounded-lg bg-panel-3 p-3 text-2xs text-fg-2">Les comptes ne sont pas activés : créez d’abord le compte administrateur (menu du compte) pour inviter des clients.</p>}

        {authOn && (
          <div>
            <p className="mb-1.5 font-medium">Comptes clients</p>
            {clients === null && !error && <Loader2 className="size-4 animate-spin text-muted" />}
            {clients?.length === 0 && <p className="text-2xs text-muted">Aucun compte client pour l’instant.{me?.role === "admin" ? " Invitez-en un ci-dessous." : ""}</p>}
            <ul className="flex flex-col gap-1.5">
              {clients?.map((c) => (
                <li key={c.id} className="flex items-center gap-2">
                  <span className="grid size-6 place-items-center rounded-full text-2xs font-semibold text-white" style={{ background: c.color }}>{c.name[0]?.toUpperCase()}</span>
                  <span className="min-w-0 flex-1 truncate">{c.name} <span className="text-muted">@{c.username}</span></span>
                  <Select aria-label={`Accès de ${c.name}`} className="w-44" value={c.access ?? ""} data-testid={`share-${c.username}`}
                    onChange={(e) => void setAccess(c.id, (e.target.value || null) as ProjectRole | null)}>
                    <option value="">Pas d’accès</option>
                    {PROJECT_ROLES.map((r) => <option key={r} value={r}>{PROJECT_ROLE_LABELS[r]}</option>)}
                  </Select>
                </li>
              ))}
            </ul>
          </div>
        )}

        {authOn && me?.role === "admin" && (
          <div className="rounded-lg border border-line p-3">
            <p className="mb-2 flex items-center gap-1.5 font-medium"><Link2 className="size-3.5" /> Inviter un nouveau client sur ce projet</p>
            <div className="flex flex-wrap gap-2">
              <TextInput value={invite.name} onChange={(e) => setInvite({ ...invite, name: e.target.value })} placeholder="Nom (facultatif)" className="h-8 w-40" aria-label="Nom du client" />
              <Select value={invite.access} onChange={(e) => setInvite({ ...invite, access: e.target.value as ProjectRole })} className="w-44" aria-label="Accès du client invité">
                {PROJECT_ROLES.map((r) => <option key={r} value={r}>{PROJECT_ROLE_LABELS[r]}</option>)}
              </Select>
              <Button variant="primary" className="h-8" onClick={() => void createInvite()} data-testid="share-invite">Créer le lien</Button>
            </div>
            {invite.link && (
              <div className="mt-2 flex gap-2">
                <TextInput readOnly value={invite.link} className="h-8 flex-1 font-mono text-2xs" aria-label="Lien d’invitation" data-testid="share-invite-link" onFocus={(e) => e.currentTarget.select()} />
                <Button variant="outline" className="h-8" onClick={() => void copy(invite.link, "invite")}>
                  {copied === "invite" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} Copier
                </Button>
              </div>
            )}
            <p className="mt-1.5 text-2xs text-muted">Lien à usage unique, valable 7 jours. Le client choisit son identifiant et son mot de passe.</p>
          </div>
        )}
        {error && <p className="text-2xs text-danger" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}
