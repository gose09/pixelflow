"use client";
import { ROLE_LABELS } from "@/lib/roles";
import { KeyRound, LogOut, MonitorDown, RefreshCw, Server, ShieldCheck, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextInput } from "@/components/ui/field";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { initials, logout, useAuth } from "@/lib/auth-client";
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
  const [dialog, setDialog] = useState<"password" | null>(null);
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
                <p className="text-2xs text-muted">@{me.username} · {ROLE_LABELS[me.role]}</p>
              </div>
              <MenuSeparator />
              {me.role !== "client" && <MenuItem onSelect={() => window.location.assign("/utilisateurs")}><Users className="size-3" /> {me.role === "admin" ? "Gérer les utilisateurs" : "Utilisateurs"}</MenuItem>}
              <MenuItem onSelect={() => setDialog("password")}><KeyRound className="size-3" /> Changer mon mot de passe</MenuItem>
              {me.role !== "client" && desktopItems}
              <MenuSeparator />
              <MenuItem onSelect={() => void logout()}><LogOut className="size-3" /> Se déconnecter</MenuItem>
            </>
          ) : (
            <>
              <div className="max-w-60 px-2 py-1.5 text-2xs leading-relaxed text-muted">Mode local : pas de mot de passe. Crée un compte pour protéger StudioFlow et inviter d'autres personnes.</div>
              <MenuItem onSelect={() => window.location.assign("/setup")}><UserPlus className="size-3" /> Créer des utilisateurs</MenuItem>
              {desktopItems}
            </>
          )}
        </MenuContent>
      </Menu>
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
