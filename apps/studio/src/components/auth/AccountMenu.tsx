"use client";
import { KeyRound, Loader2, LogOut, MonitorDown, RefreshCw, Server, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select, TextInput } from "@/components/ui/field";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { initials, logout, useAuth, type Me } from "@/lib/auth-client";
import { desktopBridge } from "@/lib/desktop-client";
import { cn } from "@/lib/cn";

export function Avatar({ name, color, size = 28, className }: { name: string; color: string; size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-white/80", className)}
      style={{ width: size, height: size, background: color, fontSize: size * 0.38 }} title={name}>
      {initials(name)}
    </span>
  );
}

/** Account button: sign out, password, team members (admins). */
export function AccountMenu({ dark }: { dark?: boolean }) {
  const status = useAuth((s) => s.status);
  const [dialog, setDialog] = useState<"users" | "password" | null>(null);
  useEffect(() => {
    if (!useAuth.getState().status) void useAuth.getState().refresh();
  }, []);
  if (!status) return null;
  const me = status.user;
  const bridge = desktopBridge();
  const desktopItems = (
    <>
      <MenuSeparator />
      {bridge ? (
        <>
          <MenuItem onSelect={() => void bridge.check()}><RefreshCw className="size-3" /> Rechercher des mises à jour</MenuItem>
          <MenuItem onSelect={() => void bridge.changeServer()}><Server className="size-3" /> Changer de serveur</MenuItem>
        </>
      ) : (
        <MenuItem onSelect={() => window.location.assign("/telechargements")}><MonitorDown className="size-3" /> Application de bureau</MenuItem>
      )}
    </>
  );
  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <button type="button" aria-label="Mon compte" data-testid="account-menu"
            className={cn("flex size-10 items-center justify-center rounded-lg", dark ? "text-white/60 hover:bg-navy-2 hover:text-white" : "hover:bg-panel-3")}>
            {me ? <Avatar name={me.name} color={me.color} size={26} /> : <ShieldCheck className="size-[18px]" strokeWidth={1.8} />}
          </button>
        </MenuTrigger>
        <MenuContent align={dark ? "start" : "end"}>
          {me ? (
            <>
              <div className="px-2 py-1.5">
                <p className="text-xs font-semibold">{me.name}</p>
                <p className="text-2xs text-muted">@{me.username} · {me.role === "admin" ? "Administrateur" : "Éditeur"}</p>
              </div>
              <MenuSeparator />
              {me.role === "admin" && <MenuItem onSelect={() => setDialog("users")}><Users className="size-3" /> Utilisateurs</MenuItem>}
              <MenuItem onSelect={() => setDialog("password")}><KeyRound className="size-3" /> Changer mon mot de passe</MenuItem>
              {desktopItems}
              <MenuSeparator />
              <MenuItem onSelect={() => void logout()}><LogOut className="size-3" /> Se déconnecter</MenuItem>
            </>
          ) : (
            <>
              <div className="max-w-60 px-2 py-1.5 text-2xs leading-relaxed text-muted">Mode local : pas de mot de passe. Crée un compte pour protéger StudioFlow et inviter d'autres personnes.</div>
              <MenuItem onSelect={() => window.location.assign("/setup")}><ShieldCheck className="size-3" /> Protéger par mot de passe</MenuItem>
              {desktopItems}
            </>
          )}
        </MenuContent>
      </Menu>
      {me && <UsersDialog open={dialog === "users"} onOpenChange={(o) => setDialog(o ? "users" : null)} me={me} />}
      <PasswordDialog open={dialog === "password"} onOpenChange={(o) => setDialog(o ? "password" : null)} />
    </>
  );
}

async function api(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.issues?.[0] ?? data.error ?? `Erreur ${res.status}`);
  return data;
}

function UsersDialog({ open, onOpenChange, me }: { open: boolean; onOpenChange: (o: boolean) => void; me: Me }) {
  const [users, setUsers] = useState<Me[]>([]);
  const [form, setForm] = useState({ name: "", username: "", password: "", role: "editor" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => void fetch("/api/users").then((r) => r.json()).then((d) => setUsers(d.users ?? []));
  useEffect(() => { if (open) load(); }, [open]);
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      load();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Utilisateurs" description="Chaque personne a son propre identifiant ; tous voient les mêmes projets.">
      <ul className="flex flex-col divide-y divide-line rounded-lg border border-line" data-testid="users-list">
        {users.map((u) => (
          <li key={u.id} className="flex items-center gap-2.5 px-3 py-2">
            <Avatar name={u.name} color={u.color} size={26} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{u.name}{u.id === me.id && <span className="text-muted"> (toi)</span>}</p>
              <p className="text-2xs text-muted">@{u.username}</p>
            </div>
            <Select aria-label={`Rôle de ${u.name}`} value={u.role} disabled={busy} className="w-32"
              onChange={(e) => void run(() => api(`/api/users/${u.id}`, "PATCH", { role: e.target.value }))}>
              <option value="admin">Administrateur</option>
              <option value="editor">Éditeur</option>
            </Select>
            <Button size="icon" title="Nouveau mot de passe" aria-label={`Nouveau mot de passe pour ${u.name}`} disabled={busy}
              onClick={() => {
                const pw = window.prompt(`Nouveau mot de passe pour ${u.name} (8 caractères minimum)`);
                if (pw) void run(() => api(`/api/users/${u.id}`, "PATCH", { password: pw }));
              }}>
              <KeyRound className="size-3.5" />
            </Button>
            <Button size="icon" title="Supprimer" aria-label={`Supprimer ${u.name}`} disabled={busy || u.id === me.id}
              onClick={() => { if (window.confirm(`Supprimer le compte de ${u.name} ?`)) void run(() => api(`/api/users/${u.id}`, "DELETE")); }}>
              <Trash2 className="size-3.5" />
            </Button>
          </li>
        ))}
      </ul>
      <form className="mt-4 rounded-lg border border-line bg-panel-2 p-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => api("/api/users", "POST", form))) setForm({ name: "", username: "", password: "", role: "editor" });
        }}>
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold"><UserPlus className="size-3.5 text-accent" /> Ajouter une personne</p>
        <div className="grid grid-cols-2 gap-2">
          <TextInput placeholder="Nom" aria-label="Nom" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="user-name" />
          <TextInput placeholder="Identifiant" aria-label="Identifiant" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} data-testid="user-username" />
          <TextInput type="password" placeholder="Mot de passe" aria-label="Mot de passe" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="user-password" />
          <Select aria-label="Rôle" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="editor">Éditeur</option>
            <option value="admin">Administrateur</option>
          </Select>
        </div>
        <p className="mt-2 text-[10px] text-muted">Les éditeurs modifient les projets ; les administrateurs gèrent aussi les comptes, la clé Claude et les versions de l'application de bureau.</p>
        {error && <p className="mt-2 text-2xs text-danger" role="alert">{error}</p>}
        <Button type="submit" variant="primary" size="sm" className="mt-2" disabled={busy || !form.name || !form.username || !form.password} data-testid="add-user">
          {busy && <Loader2 className="size-3 animate-spin" />} Ajouter
        </Button>
      </form>
    </Dialog>
  );
}

function PasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); setMsg(null); setCurrent(""); setNext(""); }} title="Changer mon mot de passe" description="Tes autres appareils seront déconnectés." className="w-[min(380px,calc(100vw-32px))]">
      <form className="flex flex-col gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api("/api/auth/password", "POST", { current, next });
            setMsg({ ok: true, text: "Mot de passe modifié" });
            setCurrent("");
            setNext("");
          } catch (err) {
            setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
          }
        }}>
        <TextInput type="password" placeholder="Mot de passe actuel" aria-label="Mot de passe actuel" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className="h-8" />
        <TextInput type="password" placeholder="Nouveau mot de passe (8 caractères min.)" aria-label="Nouveau mot de passe" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className="h-8" />
        {msg && <p className={cn("text-2xs", msg.ok ? "text-ok" : "text-danger")} role="status">{msg.text}</p>}
        <Button type="submit" variant="primary" disabled={!current || !next}>Enregistrer</Button>
      </form>
    </Dialog>
  );
}
