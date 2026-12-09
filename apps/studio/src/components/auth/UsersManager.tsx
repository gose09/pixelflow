"use client";
import { ROLE_LABELS } from "@/lib/roles";
import { KeyRound, Loader2, Trash2, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, TextInput } from "@/components/ui/field";
import type { Me } from "@/lib/auth-client";
import { Avatar } from "./AccountMenu";
import { InvitesManager } from "./InvitesManager";

async function api(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.issues?.[0] ?? data.error ?? `Erreur ${res.status}`);
  return data;
}

const EMPTY = { name: "", username: "", password: "", role: "editor" };

/** Team list; admins can add, change role, reset password and delete. */
export function UsersManager({ me }: { me: Me }) {
  const admin = me.role === "admin";
  const [users, setUsers] = useState<Me[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => void fetch("/api/users", { cache: "no-store" }).then((r) => r.json()).then((d) => setUsers(d.users ?? []));
  useEffect(load, []);
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await fn();
      load();
      if (ok) setNotice(ok);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-5">
      {admin && <InvitesManager />}
      {admin && (
        <form className="rounded-xl border border-line bg-panel p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const who = form.username;
            if (await run(() => api("/api/users", "POST", form), `Compte « ${who} » créé : transmets-lui son identifiant et son mot de passe.`)) setForm(EMPTY);
          }}>
          <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold"><UserPlus className="size-4 text-accent" /> Ou créer le compte toi-même</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <TextInput className="h-9 text-sm" placeholder="Nom (ex. Marie Dupont)" aria-label="Nom" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="user-name" />
            <TextInput className="h-9 text-sm" placeholder="Identifiant de connexion (ex. marie)" aria-label="Identifiant" autoComplete="off" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} data-testid="user-username" />
            <TextInput className="h-9 text-sm" type="password" placeholder="Mot de passe (8 caractères min.)" aria-label="Mot de passe" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="user-password" />
            <Select className="h-9 text-sm" aria-label="Rôle" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} data-testid="user-role">
              <option value="editor">Éditeur : modifie les projets</option>
              <option value="admin">Administrateur : gère aussi les comptes</option>
              <option value="client">Client : voit seulement les projets partagés avec lui</option>
            </Select>
          </div>
          <p className="mt-2 text-2xs text-muted">Les administrateurs gèrent aussi les comptes, la clé Claude et les versions de l'application de bureau. Un client ne voit que les projets que vous lui partagez (menu « Partager » d’un projet).</p>
          <Button type="submit" variant="primary" className="mt-3 h-9 px-4" disabled={busy || !form.name || !form.username || !form.password} data-testid="add-user">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />} Créer le compte
          </Button>
        </form>
      )}
      {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger" role="alert">{error}</p>}
      {notice && <p className="rounded-lg bg-ok/10 px-3 py-2 text-xs text-ok" role="status" data-testid="user-notice">{notice}</p>}
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{users ? `${users.length} compte${users.length > 1 ? "s" : ""}` : "Comptes"}</h2>
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-panel" data-testid="users-list">
          {!users && <li className="flex items-center gap-2 px-4 py-3 text-xs text-muted"><Loader2 className="size-3.5 animate-spin" /> Chargement…</li>}
          {users?.map((u) => (
            <li key={u.id} className="flex items-center gap-3 px-4 py-2.5">
              <Avatar name={u.name} color={u.color} size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{u.name}{u.id === me.id && <span className="text-muted"> (toi)</span>}</p>
                <p className="text-2xs text-muted">@{u.username}</p>
              </div>
              {admin ? (
                <>
                  <Select aria-label={`Rôle de ${u.name}`} value={u.role} disabled={busy} className="w-36"
                    onChange={(e) => void run(() => api(`/api/users/${u.id}`, "PATCH", { role: e.target.value }))}>
                    <option value="admin">Administrateur</option>
                    <option value="editor">Éditeur</option>
                    <option value="client">Client</option>
                  </Select>
                  <Button size="icon" title="Nouveau mot de passe" aria-label={`Nouveau mot de passe pour ${u.name}`} disabled={busy}
                    onClick={() => {
                      const pw = window.prompt(`Nouveau mot de passe pour ${u.name} (8 caractères minimum)`);
                      if (pw) void run(() => api(`/api/users/${u.id}`, "PATCH", { password: pw }), `Mot de passe de ${u.name} modifié.`);
                    }}>
                    <KeyRound className="size-3.5" />
                  </Button>
                  <Button size="icon" title="Supprimer" aria-label={`Supprimer ${u.name}`} disabled={busy || u.id === me.id}
                    onClick={() => { if (window.confirm(`Supprimer le compte de ${u.name} ?`)) void run(() => api(`/api/users/${u.id}`, "DELETE")); }}>
                    <Trash2 className="size-3.5" />
                  </Button>
                </>
              ) : (
                <span className="text-2xs text-muted">{ROLE_LABELS[u.role]}</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
