"use client";
import { SITE_TEMPLATES, type SiteTemplate } from "@studioflow/core";
import { ArrowRight, Bookmark, Eye, FileUp, LayoutTemplate, Loader2, MonitorDown, MoreHorizontal, Plus, Share2, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { Logo } from "@/editor/TopBar";
import { DesktopUpdateButton } from "@/components/desktop/UpdateButton";
import { AccountMenu } from "@/components/auth/AccountMenu";
import { ShareDialog } from "@/components/auth/ShareDialog";
import { useAuth } from "@/lib/auth-client";
import type { ProjectRole } from "@/lib/roles";

interface Summary { id: string; name: string; updatedAt: string; pageCount: number; library?: boolean; template?: boolean; access?: ProjectRole }

/** Miniature of a site template, drawn with its own colours. */
function TemplatePreview({ t }: { t: SiteTemplate["preview"] }) {
  return (
    <div className="flex aspect-[16/10] flex-col gap-1.5 rounded-lg border border-line p-2.5" style={{ background: t.background }} aria-hidden>
      <div className="flex items-center gap-1">
        <span className="size-2 rounded-sm" style={{ background: t.accent }} />
        <span className="h-1 w-6 rounded bg-black/60" />
        <span className="ml-auto h-1 w-3 rounded bg-black/20" />
        <span className="h-1 w-3 rounded bg-black/20" />
        <span className="h-2 w-5 rounded-sm" style={{ background: t.accent }} />
      </div>
      <div className="mt-1 flex flex-1 flex-col items-center justify-center gap-1">
        <span className={t.serif ? "font-serif text-base font-semibold leading-none text-black/80" : "text-base font-bold leading-none text-black/80"}>Aa</span>
        <span className="h-1 w-3/5 rounded bg-black/25" />
        <span className="h-1 w-2/5 rounded bg-black/15" />
        <span className="mt-1 h-2.5 w-10 rounded-sm" style={{ background: t.accent }} />
      </div>
      <div className="grid grid-cols-3 gap-1">
        {[0, 1, 2].map((i) => <span key={i} className="h-3 rounded-sm bg-white/80 ring-1 ring-black/5" />)}
      </div>
    </div>
  );
}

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
  const [sharing, setSharing] = useState<Summary | null>(null);
  const me = useAuth((s) => s.status?.user);
  const isClient = me?.role === "client";
  useEffect(() => { void useAuth.getState().refresh(); }, []);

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

  /** Offer (or stop offering) a project as a starting point for new ones. */
  const toggleTemplate = async (s: Summary) => {
    const res = await fetch(`/api/projects/${s.id}`);
    if (!res.ok) return setError("Projet introuvable");
    const project = await res.json();
    project.settings = { ...project.settings, template: s.template ? undefined : true };
    const saved = await fetch(`/api/projects/${s.id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project, expectedUpdatedAt: project.updatedAt }),
    });
    if (!saved.ok) setError("Impossible d'enregistrer le modèle");
    void load();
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
          {!isClient && <><DesktopUpdateButton />
          <Link href="/telechargements" className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-fg-2 hover:bg-panel-3 hover:text-fg" data-testid="downloads-link">
            <MonitorDown className="size-3.5" /> Application de bureau
          </Link>
          <Link href="/utilisateurs" className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-fg-2 hover:bg-panel-3 hover:text-fg" data-testid="users-link">
            <Users className="size-3.5" /> Utilisateurs
          </Link></>}
          <AccountMenu />
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-6 py-12">
        {isClient ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">Bonjour {me?.name}</h1>
            <p className="mt-1 text-sm text-muted">Les sites partagés avec vous, en direct : chaque modification de l’équipe apparaît aussitôt.</p>
          </>
        ) : <>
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

        <section className="mt-10" aria-labelledby="templates-title">
          <h2 id="templates-title" className="flex items-center gap-2 text-sm font-semibold"><LayoutTemplate className="size-4 text-muted" /> Partir d'un modèle</h2>
          <p className="mt-0.5 text-xs text-muted">Un site complet (pages, textes, couleurs) que vous modifiez ensuite librement. Le nom saisi ci-dessus est utilisé s'il est rempli.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5" data-testid="site-templates">
            {SITE_TEMPLATES.map((t) => (
              <button key={t.id} type="button" disabled={busy} data-testid={`site-template-${t.id}`}
                onClick={() => void create({ name: name.trim() || t.label, template: t.id })}
                className="group rounded-xl border border-line bg-panel p-2 text-left transition-all hover:border-accent/60 hover:shadow-md disabled:opacity-60">
                <TemplatePreview t={t.preview} />
                <p className="mt-2 px-0.5 text-xs font-medium">{t.label}</p>
                <p className="px-0.5 text-2xs leading-snug text-muted">{t.pages.length} pages · {t.description}</p>
              </button>
            ))}
            {projects?.filter((p) => p.template).map((p) => (
              <button key={p.id} type="button" disabled={busy} data-testid="user-template"
                onClick={() => void create({ name: name.trim() || `${p.name} (copie)`, from: p.id })}
                className="group rounded-xl border border-line bg-panel p-2 text-left transition-all hover:border-accent/60 hover:shadow-md disabled:opacity-60">
                <div className="flex aspect-[16/10] items-end rounded-lg bg-[radial-gradient(120%_120%_at_0%_0%,#ffe9d6_0%,#f6f7f9_65%)] p-2.5">
                  <span className="text-sm font-semibold tracking-tight text-fg/90">{p.name}</span>
                </div>
                <p className="mt-2 flex items-center gap-1 px-0.5 text-xs font-medium"><Bookmark className="size-3 text-accent" /> {p.name}</p>
                <p className="px-0.5 text-2xs leading-snug text-muted">Mon modèle · {p.pageCount} page{p.pageCount > 1 ? "s" : ""}</p>
              </button>
            ))}
          </div>
        </section>

        </>}

        <h2 className="mt-10 text-sm font-semibold">{isClient ? "Vos sites" : "Mes projets"}</h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects === null && <Loader2 className="size-5 animate-spin text-muted" />}
          {projects?.length === 0 && (
            <p className="col-span-full rounded-xl border border-dashed border-line p-10 text-center text-sm text-muted">{isClient ? "Aucun site n’est encore partagé avec vous." : "Aucun projet pour l'instant. Créez le premier ci-dessus."}</p>
          )}
          {projects?.map((p) => (
            <div key={p.id} className="group relative rounded-xl border border-line bg-panel transition-colors hover:border-line-strong">
              <Link href={p.access === "viewer" ? `/voir/${p.id}` : `/editor/${p.id}`} className="block p-4" data-testid="project-card">
                <div className="mb-4 flex aspect-[16/9] items-end rounded-lg bg-[radial-gradient(120%_120%_at_0%_0%,#dbe6ff_0%,#f6f7f9_65%)] p-3">
                  <span className="text-lg font-semibold tracking-tight text-fg/90">{p.name}</span>
                </div>
                <p className="truncate text-sm font-medium">{p.name}</p>
                <p className="mt-0.5 text-2xs text-muted">{p.library && <span className="mr-1 rounded bg-component/10 px-1 py-px font-medium text-component">Bibliothèque</span>}{p.template && <span className="mr-1 rounded bg-accent/10 px-1 py-px font-medium text-accent">Modèle</span>}{p.access && <span className="mr-1 rounded bg-panel-3 px-1 py-px font-medium text-fg-2">{p.access === "viewer" ? "Lecture" : "Édition"}</span>}{p.pageCount} page{p.pageCount > 1 ? "s" : ""} · modifié {relative(p.updatedAt)}</p>
                <ArrowRight className="absolute bottom-4 right-4 size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
              </Link>
              {isClient && p.access === "editor" && (
                <Link href={`/voir/${p.id}`} className="absolute right-3 top-3 flex items-center gap-1 rounded-md bg-white/80 px-1.5 py-1 text-2xs font-medium text-fg-2 shadow-sm hover:text-fg">
                  <Eye className="size-3" /> En direct
                </Link>
              )}
              {!isClient && <div className="absolute right-3 top-3">
                <Menu>
                  <MenuTrigger asChild>
                    <button type="button" aria-label={`Actions pour ${p.name}`} className="rounded-md bg-white/80 p-1 text-fg-2 shadow-sm opacity-0 hover:text-fg group-hover:opacity-100 data-[state=open]:opacity-100">
                      <MoreHorizontal className="size-4" />
                    </button>
                  </MenuTrigger>
                  <MenuContent align="end">
                    <MenuItem onSelect={() => setSharing(p)} data-testid="share-project"><Share2 className="size-3" /> Partager…</MenuItem>
                    <MenuItem onSelect={() => window.open(`/voir/${p.id}`, "_blank")}><Eye className="size-3" /> Vue client en direct</MenuItem>
                    <MenuItem onSelect={() => void toggleTemplate(p)} data-testid="toggle-template">
                      <Bookmark className="size-3" /> {p.template ? "Retirer des modèles" : "Enregistrer comme modèle"}
                    </MenuItem>
                    <MenuItem onSelect={() => { window.location.href = `/api/projects/${p.id}/export?format=json`; }}>Exporter en JSON</MenuItem>
                    <MenuItem danger onSelect={async () => {
                      if (!window.confirm(`Supprimer définitivement « ${p.name} » ?`)) return;
                      await fetch(`/api/projects/${p.id}`, { method: "DELETE" });
                      void load();
                    }}><Trash2 className="size-3" /> Supprimer</MenuItem>
                  </MenuContent>
                </Menu>
              </div>}
            </div>
          ))}
        </div>
      </div>
      {sharing && <ShareDialog project={sharing} open onOpenChange={(o) => { if (!o) setSharing(null); }} />}
    </main>
  );
}
