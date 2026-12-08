"use client";
import { ArrowLeft, Apple, Download, FileUp, Loader2, Monitor, RefreshCw, Server, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccountMenu } from "@/components/auth/AccountMenu";
import { DesktopUpdateButton } from "@/components/desktop/UpdateButton";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { Logo } from "@/editor/TopBar";
import { useAuth } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { desktopBridge, useDesktopUpdate } from "@/lib/desktop-client";

type Platform = "windows" | "mac" | "linux" | "update";
interface ReleaseFile { name: string; size: number; platform: Platform }
interface Release { version: string; notes: string; createdAt: string; files: ReleaseFile[] }

const PLATFORMS: Record<Exclude<Platform, "update">, { label: string; icon: typeof Monitor }> = {
  windows: { label: "Windows", icon: Monitor },
  mac: { label: "macOS", icon: Apple },
  linux: { label: "Linux", icon: Server },
};

const VERSION_RE = /^\d{1,4}\.\d{1,4}\.\d{1,6}(-[0-9A-Za-z.-]{1,30})?$/;

function detectPlatform(): Exclude<Platform, "update"> {
  if (typeof navigator === "undefined") return "windows";
  const ua = navigator.userAgent;
  if (/Mac/i.test(ua)) return "mac";
  if (/Linux|X11/i.test(ua) && !/Android/i.test(ua)) return "linux";
  return "windows";
}

const size = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`);
const date = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const fileUrl = (name: string) => `/api/desktop/updates/${encodeURIComponent(name)}`;

/** Main installer of a platform (AppImage before deb, dmg before zip). */
function installers(r: Release, platform: Exclude<Platform, "update">): ReleaseFile[] {
  const order = [".exe", ".msi", ".dmg", ".AppImage", ".deb", ".rpm", ".zip", ".tar.gz"];
  const rank = (f: ReleaseFile) => order.findIndex((e) => f.name.endsWith(e));
  return r.files.filter((f) => f.platform === platform).sort((a, b) => rank(a) - rank(b));
}

export function Downloads() {
  const status = useAuth((s) => s.status);
  const [releases, setReleases] = useState<Release[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [platform, setPlatform] = useState<Exclude<Platform, "update">>("windows");
  const isAdmin = !status?.user || status.user.role === "admin";

  const load = useCallback(async () => {
    const res = await fetch("/api/desktop/releases", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setError(data.error ?? `Erreur ${res.status}`);
    setReleases(data.releases);
  }, []);

  useEffect(() => {
    setPlatform(detectPlatform());
    void useAuth.getState().refresh();
    void load();
  }, [load]);

  const latest = releases?.find((r) => r.files.some((f) => f.platform !== "update"));
  const older = releases?.filter((r) => r !== latest) ?? [];

  return (
    <div className="min-h-screen bg-panel-2/40">
      <header className="flex h-14 items-center gap-3 border-b border-line bg-panel px-6">
        <Link href="/" className="flex items-center gap-3">
          <Logo className="size-6" />
          <span className="text-sm font-semibold tracking-tight">StudioFlow</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <DesktopUpdateButton />
          <AccountMenu />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        <Link href="/" className="inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3" /> Projets</Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Application de bureau</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          StudioFlow dans sa propre fenêtre, connecté à ce serveur. Quand une nouvelle version est publiée ici, l'application affiche
          un bouton <b className="font-medium text-fg">Nouvelle mise à jour</b> : un clic la télécharge, un second l'installe.
        </p>

        <InDesktop />

        {error && <p className="mt-6 text-sm text-danger" role="alert">{error}</p>}
        {!releases && !error && <Loader2 className="mt-8 size-5 animate-spin text-muted" />}

        {releases && !latest && (
          <div className="mt-8 rounded-2xl border border-dashed border-line-strong bg-panel p-8 text-center" data-testid="no-release">
            <Download className="mx-auto size-6 text-muted" />
            <p className="mt-2 text-sm font-medium">Aucune version publiée pour l'instant</p>
            <p className="mt-1 text-xs text-muted">
              {isAdmin ? "Construis l'application (voir docs/DESKTOP.md) puis publie les fichiers ci-dessous." : "Un administrateur doit publier une première version."}
            </p>
          </div>
        )}

        {latest && (
          <section className="mt-8 rounded-2xl border border-line bg-panel p-6 shadow-sm" data-testid="latest-release">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="text-lg font-semibold">Version {latest.version}</h2>
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-2xs font-medium text-accent">Dernière</span>
              <span className="text-xs text-muted">{date(latest.createdAt)}</span>
            </div>
            {latest.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-fg-2">{latest.notes}</p>}
            <div className="mt-5 flex flex-wrap gap-2">
              {(Object.keys(PLATFORMS) as Array<keyof typeof PLATFORMS>)
                .sort((a, b) => (a === platform ? -1 : b === platform ? 1 : 0))
                .map((p) => {
                  const main = installers(latest, p)[0];
                  if (!main) return null;
                  const { label, icon: Icon } = PLATFORMS[p];
                  return (
                    <a key={p} href={fileUrl(main.name)} data-testid={`download-${p}`}
                      className={cn("inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors",
                        p === platform ? "bg-accent text-white hover:bg-accent/90" : "border border-line-strong hover:bg-panel-3")}>
                      <Icon className="size-4" /> Télécharger pour {label}
                      <span className={cn("text-2xs", p === platform ? "text-white/70" : "text-muted")}>{size(main.size)}</span>
                    </a>
                  );
                })}
            </div>
            <FileList release={latest} />
          </section>
        )}

        {older.length > 0 && (
          <section className="mt-8">
            <h2 className="text-sm font-semibold">Versions précédentes</h2>
            <div className="mt-2 divide-y divide-line rounded-xl border border-line bg-panel">
              {older.map((r) => (
                <details key={r.version} className="group px-4 py-3">
                  <summary className="flex cursor-pointer list-none items-center gap-2 text-sm">
                    <span className="font-medium">Version {r.version}</span>
                    <span className="text-xs text-muted">{date(r.createdAt)}</span>
                    {isAdmin && <DeleteRelease version={r.version} onDone={load} />}
                  </summary>
                  {r.notes && <p className="mt-2 whitespace-pre-wrap text-xs text-fg-2">{r.notes}</p>}
                  <FileList release={r} />
                </details>
              ))}
            </div>
          </section>
        )}

        {isAdmin && <Publish onDone={load} latest={latest?.version} />}
        {isAdmin && latest && (
          <p className="mt-3 text-right"><DeleteRelease version={latest.version} onDone={load} label="Retirer la dernière version" /></p>
        )}
      </main>
    </div>
  );
}

function FileList({ release }: { release: Release }) {
  const files = release.files.filter((f) => f.platform !== "update");
  if (!files.length) return null;
  return (
    <ul className="mt-4 grid gap-1 sm:grid-cols-2">
      {files.map((f) => (
        <li key={f.name}>
          <a href={fileUrl(f.name)} className="flex items-center gap-2 rounded-md px-2 py-1 text-xs text-fg-2 hover:bg-panel-3 hover:text-fg">
            <Download className="size-3 shrink-0" /> <span className="truncate">{f.name}</span> <span className="ml-auto shrink-0 text-muted">{size(f.size)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function InDesktop() {
  const state = useDesktopUpdate();
  const bridge = desktopBridge();
  if (!bridge || !state) return null;
  const text: Record<typeof state.status, string> = {
    idle: "", checking: "Recherche d'une mise à jour…", none: "Tu as la dernière version.",
    available: `La version ${state.version ?? ""} est disponible.`, downloading: `Téléchargement… ${Math.round(state.percent ?? 0)} %`,
    ready: "Mise à jour téléchargée : redémarre pour l'installer.", error: state.message ?? "Mise à jour impossible.",
  };
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-sm" data-testid="desktop-info">
      <Monitor className="size-4 text-accent" />
      <span>Tu utilises l'application de bureau, version <b className="font-semibold">{bridge.version}</b>.</span>
      <span className={cn("text-xs", state.status === "error" ? "text-danger" : "text-muted")}>{text[state.status]}</span>
      <span className="ml-auto flex gap-2">
        <DesktopUpdateButton />
        {!["available", "downloading", "ready"].includes(state.status) && (
          <Button variant="outline" onClick={() => void bridge.check()} disabled={state.status === "checking"}>
            <RefreshCw className={cn("size-3.5", state.status === "checking" && "animate-spin")} /> Rechercher
          </Button>
        )}
      </span>
    </div>
  );
}

function DeleteRelease({ version, onDone, label }: { version: string; onDone: () => void; label?: string }) {
  return (
    <button type="button" className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs text-muted hover:bg-red-50 hover:text-danger", !label && "ml-auto")}
      onClick={async (e) => {
        e.preventDefault();
        if (!window.confirm(`Supprimer la version ${version} et ses fichiers du serveur ?`)) return;
        const res = await fetch(`/api/desktop/releases/${encodeURIComponent(version)}`, { method: "DELETE" });
        if (!res.ok) window.alert((await res.json().catch(() => ({}))).error ?? "Suppression impossible");
        onDone();
      }}>
      <Trash2 className="size-3" /> {label ?? "Supprimer"}
    </button>
  );
}

/** Upload with progress (fetch has no upload progress). */
function put(url: string, file: File, onProgress: (loaded: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      if (xhr.status < 300) return resolve();
      let msg = `Erreur ${xhr.status}`;
      try {
        msg = JSON.parse(xhr.responseText).error ?? msg;
      } catch {}
      reject(new Error(`${file.name} : ${msg}`));
    };
    xhr.onerror = () => reject(new Error(`${file.name} : envoi interrompu`));
    xhr.send(file);
  });
}

async function guessVersion(files: File[]): Promise<string> {
  for (const f of files.filter((x) => x.name.endsWith(".yml"))) {
    const m = /^version:\s*['"]?([^'"\s]+)/m.exec(await f.text());
    if (m && VERSION_RE.test(m[1]!)) return m[1]!;
  }
  for (const f of files) {
    const m = /(\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)/.exec(f.name);
    if (m && VERSION_RE.test(m[1]!)) return m[1]!;
  }
  return "";
}

function Publish({ onDone, latest }: { onDone: () => void; latest?: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [version, setVersion] = useState("");
  const [notes, setNotes] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const add = async (list: FileList | null) => {
    if (!list) return;
    const next = [...files, ...Array.from(list)].filter((f, i, all) => all.findIndex((x) => x.name === f.name) === i);
    setFiles(next);
    if (!version) setVersion(await guessVersion(next));
  };

  const publish = async () => {
    setError(null);
    if (!VERSION_RE.test(version)) return setError("Version attendue au format 1.2.3");
    if (!files.length) return setError("Ajoute les fichiers générés par electron-builder");
    const total = files.reduce((n, f) => n + f.size, 0);
    // Installers first, update descriptions (latest*.yml) last: the app only sees the new version once everything is there.
    const ordered = [...files].sort((a, b) => Number(a.name.endsWith(".yml")) - Number(b.name.endsWith(".yml")));
    setProgress(0);
    try {
      const res = await fetch("/api/desktop/releases", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version, notes }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Erreur ${res.status}`);
      let done = 0;
      for (const f of ordered) {
        await put(`/api/desktop/releases/${encodeURIComponent(version)}/files/${encodeURIComponent(f.name)}`, f, (n) => setProgress(((done + n) / total) * 100));
        done += f.size;
      }
      setFiles([]);
      setVersion("");
      setNotes("");
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress(null);
    }
  };

  return (
    <section className="mt-10 rounded-2xl border border-line bg-panel p-6" data-testid="publish-release">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><Upload className="size-4 text-accent" /> Publier une version</h2>
      <p className="mt-1 text-xs text-muted">
        Dépose le contenu du dossier <code className="rounded bg-panel-3 px-1 font-mono">apps/desktop/release</code> : installateurs
        (.exe, .dmg, .zip, .AppImage, .deb) et fichiers <code className="rounded bg-panel-3 px-1 font-mono">latest*.yml</code> qui
        déclenchent la mise à jour dans l'application.{latest ? ` Version actuelle : ${latest}.` : ""}
      </p>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}
        onClick={() => input.current?.click()}
        className={cn("mt-4 flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center transition-colors hover:bg-panel-2", over && "border-accent bg-accent-soft")}
      >
        <FileUp className="size-5 text-muted" />
        <p className="text-xs"><b className="font-medium">Glisse les fichiers ici</b> ou clique pour les choisir</p>
        <input ref={input} type="file" multiple hidden data-testid="release-files" onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
      </div>
      {files.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1">
          {files.map((f) => (
            <li key={f.name} className="flex items-center gap-2 rounded-md bg-panel-2 px-2 py-1 text-xs">
              <span className="truncate">{f.name}</span>
              <span className="ml-auto shrink-0 text-muted">{size(f.size)}</span>
              <button type="button" aria-label={`Retirer ${f.name}`} className="text-muted hover:text-danger" onClick={() => setFiles(files.filter((x) => x !== f))}><Trash2 className="size-3" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-[160px_1fr]">
        <label className="text-xs font-medium">Version
          <TextInput value={version} onChange={(e) => setVersion(e.target.value.trim())} placeholder="1.0.0" className="mt-1 h-9" data-testid="release-version" />
        </label>
        <label className="text-xs font-medium">Nouveautés (facultatif)
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={4000} placeholder="Ce qui change dans cette version…"
            className="mt-1 block w-full rounded-md border border-line-strong bg-panel px-2.5 py-2 text-xs outline-none focus:border-accent" data-testid="release-notes" />
        </label>
      </div>
      {error && <p className="mt-3 text-xs text-danger" role="alert">{error}</p>}
      <div className="mt-4 flex items-center gap-3">
        <Button variant="primary" className="h-9 px-4" onClick={() => void publish()} disabled={progress !== null} data-testid="release-publish">
          {progress !== null ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Publier
        </Button>
        {progress !== null && (
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel-3"><div className="h-full bg-accent transition-[width]" style={{ width: `${progress}%` }} /></div>
        )}
      </div>
    </section>
  );
}
