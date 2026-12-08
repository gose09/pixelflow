"use client";
import { useEffect, useState } from "react";
import { AuthShell, Field, SubmitButton, useSubmit } from "@/components/auth/AuthCard";

interface Status { needsSetup: boolean; setupCodeRequired: boolean }

export default function SetupPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [form, setForm] = useState({ name: "", username: "", password: "", confirm: "", code: "" });
  const [mismatch, setMismatch] = useState(false);
  const { busy, error, submit } = useSubmit("/api/auth/setup", () => "/utilisateurs?bienvenue=1");
  useEffect(() => {
    void fetch("/api/auth/setup");
    void fetch("/api/auth/status").then((r) => r.json()).then((s: Status) => {
      if (!s.needsSetup) window.location.replace("/login");
      else setStatus(s);
    });
  }, []);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <AuthShell
      title="Créer le compte administrateur"
      subtitle="Ce compte protège StudioFlow par mot de passe. Tu pourras ensuite inviter d'autres personnes depuis « Utilisateurs »."
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setMismatch(form.password !== form.confirm);
          if (form.password === form.confirm) void submit({ name: form.name, username: form.username, password: form.password, code: form.code || undefined });
        }}
      >
        <Field label="Ton nom" autoFocus value={form.name} onChange={set("name")} placeholder="Marie" data-testid="setup-name" />
        <Field label="Identifiant de connexion" autoComplete="username" value={form.username} onChange={set("username")} placeholder="marie" data-testid="setup-username" />
        <Field label="Mot de passe (8 caractères minimum)" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} data-testid="setup-password" />
        <Field label="Confirmer le mot de passe" type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} data-testid="setup-confirm" />
        {status?.setupCodeRequired && (
          <Field label="Code d'installation (affiché dans les journaux du serveur)" value={form.code} onChange={set("code")} placeholder="123-456-789" data-testid="setup-code" />
        )}
        {mismatch && <p className="text-2xs text-danger" role="alert">Les deux mots de passe ne correspondent pas</p>}
        {error && <p className="text-2xs text-danger" role="alert">{error}</p>}
        <SubmitButton busy={busy}>Créer le compte</SubmitButton>
      </form>
    </AuthShell>
  );
}
