"use client";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { AuthShell, Field, SubmitButton, useSubmit } from "@/components/auth/AuthCard";

interface Info { role: Role; name: string; expiresAt: string }

export function Invitation({ token }: { token: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", username: "", password: "", confirm: "" });
  const [mismatch, setMismatch] = useState(false);
  const { busy, error, submit } = useSubmit("/api/auth/invite", () => "/");
  useEffect(() => {
    void fetch(`/api/auth/invite?token=${encodeURIComponent(token)}`).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setInvalid(d.error ?? "Lien invalide");
      setInfo(d);
      setForm((f) => ({ ...f, name: d.name ?? "" }));
    });
  }, [token]);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  if (invalid) {
    return (
      <AuthShell title="Invitation expirée" subtitle={invalid}>
        <a href="/login" className="text-xs font-medium text-accent hover:underline">J'ai déjà un compte : me connecter</a>
      </AuthShell>
    );
  }
  if (!info) {
    return <AuthShell title="Invitation" subtitle="Vérification du lien…"><Loader2 className="size-5 animate-spin text-muted" /></AuthShell>;
  }
  return (
    <AuthShell
      title="Tu es invité·e sur StudioFlow"
      subtitle={`Crée ton compte ${ROLE_LABELS[info.role].toLowerCase()} : choisis ton identifiant et ton mot de passe. Ce lien ne sert qu'une fois (valable jusqu'au ${new Date(info.expiresAt).toLocaleDateString("fr-FR")}).`}
    >
      <form
        className="flex flex-col gap-3"
        data-testid="invite-form"
        onSubmit={(e) => {
          e.preventDefault();
          setMismatch(form.password !== form.confirm);
          if (form.password === form.confirm) void submit({ token, name: form.name, username: form.username, password: form.password });
        }}
      >
        <Field label="Ton nom" autoFocus value={form.name} onChange={set("name")} placeholder="Marie Dupont" data-testid="invite-name" />
        <Field label="Identifiant de connexion" autoComplete="username" value={form.username} onChange={set("username")} placeholder="marie" data-testid="invite-username" />
        <Field label="Mot de passe (8 caractères minimum)" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} data-testid="invite-password" />
        <Field label="Confirmer le mot de passe" type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} data-testid="invite-confirm" />
        {mismatch && <p className="text-2xs text-danger" role="alert">Les deux mots de passe ne correspondent pas</p>}
        {error && <p className="text-2xs text-danger" role="alert">{error}</p>}
        <SubmitButton busy={busy}>Créer mon compte</SubmitButton>
      </form>
    </AuthShell>
  );
}
