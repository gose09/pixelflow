"use client";
import { ArrowRight, FileUp, Loader2, MonitorDown, MoreHorizontal, Plus, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { Logo } from "@/editor/TopBar";
import { DesktopUpdateButton } from "@/components/desktop/UpdateButton";
import { AccountMenu } from "@/components/auth/AccountMenu";

interface Summary { id: string; name: string; updatedAt: string; pageCount: number; library?: boolean }

function relative(iso: string) {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return "à l'instant";
  if (d < 3600) return `il y a ${Math.floor(d / 60)} min`;
  if (d < 86400) return `il y a ${Math.floor(d / 3600)} h`;
  return new Date(iso).toLocaleDateString("fr-FR");
}

export function Dashboard() {
  const router = useRouter();
  const [projects, setProjects] = useState<Summary[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    const res = await fetch("/api/projects");
    setProjects(res.ok ? await res.json() : []);
  };
  useEffect(() => { void load(); }, []);

  const create = async (body: unknown) => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError([data.error, ...(data.issues ?? [])].filter(Boolean).join(" — "));
    router.push(`/editor/${data.id}`);
  };

  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      await create({ import: JSON.parse(await f.text()) });
    } catch {
      setError("Ce fichier n'est pas un JSON valide");
    }
  };

  return (
    <main className="min-h-screen bg-bg">
      <header className="flex h-14 items-center gap-3 border-b border-line px-6">
        <Logo className="size-6" />
        <span className="text-sm font-semibold tracking-tight">StudioFlow</span>
        <span className="rounded bg-panel-3 px-1.5 py-0.5 text-2xs text-muted">v0.2</span>
        <div className="ml-auto flex items-center gap-2">
          <DesktopUpdateButton />
          <Link href="/telechargements" className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-fg-2 hover:bg-panel-3 hover:text-fg" data-testid="downloads-link">
            <MonitorDown className="size-3.5" /> Application de bureau
          </Link>
          <Link href="/utilisateurs" className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-fg-2 hover:bg-panel-3 hover:text-fg" data-testid="users-link">
            <Users className="size-3.5" /> Utilisateurs
          </Link>
          <AccountMenu />
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-6 py-12">
        <h1 className="text-2xl font-semibold tracking-tight">Projets</h1>
        <p className="mt-1 text-sm text-muted">Concevez visuellement, obtenez du vrai code React + Tailwind, exportez un projet Next.js.</p>

        <form className="mt-8 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void create({ name: name.trim() }); }}>
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du nouveau projet" className="h-9 max-w-sm text-sm" aria-label="Nom du nouveau projet" data-testid="new-project-name" />
          <Button type="submit" variant="primary" className="h-9 px-4" disabled={!name.trim() || busy} data-testid="create-project">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Créer
          </Button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => importFile(e.target.files?.[0])} />
          <Button variant="outline" className="h-9 px-3" onClick={() => fileRef.current?.click()}><FileUp className="size-4" /> Importer un JSON</Button>
        </form>
        {error && <p className="mt-3 text-xs text-danger" role="alert">{error}</p>}

        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects === null && <Loader2 className="size-5 animate-spin text-muted" />}
          {projects?.length === 0 && (
            <p className="col-span-full rounded-xl border border-dashed border-line p-10 text-center text-sm text-muted">Aucun projet pour l'instant. Créez le premier ci-dessus.</p>
          )}
          {projects?.map((p) => (
            <div key={p.id} className="group relative rounded-xl border border-line bg-panel transition-colors hover:border-line-strong">
              <Link href={`/editor/${p.id}`} className="block p-4" data-testid="project-card">
                <div className="mb-4 flex aspect-[16/9] items-end rounded-lg bg-[radial-gradient(120%_120%_at_0%_0%,#dbe6ff_0%,#f6f7f9_65%)] p-3">
                  <span className="text-lg font-semibold tracking-tight text-fg/90">{p.name}</span>
                </div>
                <p className="truncate text-sm font-medium">{p.name}</p>
                <p className="mt-0.5 text-2xs text-muted">{p.library && <span className="mr-1 rounded bg-component/10 px-1 py-px font-medium text-component">Bibliothèque</span>}{p.pageCount} page{p.pageCount > 1 ? "s" : ""} · modifié {relative(p.updatedAt)}</p>
                <ArrowRight className="absolute bottom-4 right-4 size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
              </Link>
              <div className="absolute right-3 top-3">
                <Menu>
                  <MenuTrigger asChild>
                    <button type="button" aria-label={`Actions pour ${p.name}`} className="rounded-md bg-white/80 p-1 text-fg-2 shadow-sm opacity-0 hover:text-fg group-hover:opacity-100 data-[state=open]:opacity-100">
                      <MoreHorizontal className="size-4" />
                    </button>
                  </MenuTrigger>
                  <MenuContent align="end">
                    <MenuItem onSelect={() => { window.location.href = `/api/projects/${p.id}/export?format=json`; }}>Exporter en JSON</MenuItem>
                    <MenuItem danger onSelect={async () => {
                      if (!window.confirm(`Supprimer définitivement « ${p.name} » ?`)) return;
                      await fetch(`/api/projects/${p.id}`, { method: "DELETE" });
                      void load();
                    }}><Trash2 className="size-3" /> Supprimer</MenuItem>
                  </MenuContent>
                </Menu>
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
