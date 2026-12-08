"use client";
import { useState } from "react";
import { AuthShell, Field, SubmitButton, useSubmit } from "@/components/auth/AuthCard";

/** Only same-site paths are accepted as a destination after login. */
function nextPath(): string {
  const n = new URLSearchParams(window.location.search).get("next") ?? "/";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, submit } = useSubmit("/api/auth/login", nextPath);
  return (
    <AuthShell title="Connexion" subtitle="Connecte-toi pour accéder à tes projets.">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit({ username, password }); }}>
        <Field label="Identifiant" autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} data-testid="login-username" />
        <Field label="Mot de passe" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} data-testid="login-password" />
        {error && <p className="text-2xs text-danger" role="alert">{error}</p>}
        <SubmitButton busy={busy}>Se connecter</SubmitButton>
      </form>
      <p className="mt-4 text-[10px] leading-relaxed text-muted">Mot de passe oublié ? Un administrateur peut le réinitialiser depuis « Utilisateurs ».</p>
    </AuthShell>
  );
}
