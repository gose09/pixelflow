"use client";
import { ArrowLeft, Loader2, PartyPopper, ShieldCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AccountMenu } from "@/components/auth/AccountMenu";
import { UsersManager } from "@/components/auth/UsersManager";
import { useAuth } from "@/lib/auth-client";
import { Logo } from "@/editor/TopBar";

export function Users() {
  const status = useAuth((s) => s.status);
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    void useAuth.getState().refresh();
    setWelcome(new URLSearchParams(window.location.search).has("bienvenue"));
  }, []);
  const me = status?.user ?? null;
  return (
    <main className="min-h-screen bg-bg">
      <header className="flex h-14 items-center gap-3 border-b border-line px-6">
        <Link href="/" className="flex items-center gap-3"><Logo className="size-6" /><span className="text-sm font-semibold tracking-tight">StudioFlow</span></Link>
        <div className="ml-auto"><AccountMenu /></div>
      </header>
      <div className="mx-auto max-w-2xl px-6 py-10">
        <Link href="/" className="mb-4 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" /> Projets</Link>
        <h1 className="text-2xl font-semibold tracking-tight">Utilisateurs</h1>
        <p className="mt-1 text-sm text-muted">Chaque personne a son propre identifiant et voit les mêmes projets ; vous voyez les curseurs des autres en direct.</p>
        <div className="mt-6">
          {!status ? (
            <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" /> Chargement…</p>
          ) : !me ? (
            <div className="rounded-xl border border-line bg-panel p-5" data-testid="users-local">
              <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4 text-accent" /> StudioFlow est en mode local, sans mot de passe</p>
              <p className="mt-2 text-xs leading-relaxed text-fg-2">
                Pour créer des utilisateurs, commence par créer ton compte : il devient administrateur et protège l'accès.
                Tu pourras ensuite ajouter autant de personnes que tu veux sur cette page.
              </p>
              <Link href="/setup" className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-white hover:bg-accent/90" data-testid="users-setup">
                <UserPlus className="size-4" /> Créer le compte administrateur
              </Link>
            </div>
          ) : (
            <>
              {welcome && me.role === "admin" && (
                <p className="mb-5 flex items-start gap-2 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 text-xs leading-relaxed" data-testid="users-welcome">
                  <PartyPopper className="mt-0.5 size-4 shrink-0 text-accent" />
                  Ton compte administrateur est prêt. Ajoute maintenant les personnes qui doivent accéder à StudioFlow.
                </p>
              )}
              <UsersManager me={me} />
            </>
          )}
        </div>
      </div>
    </main>
  );
}
