"use client";
import { DESKTOP_PREVIEW_WIDTH, loadProject, type Project } from "@studioflow/core";
import { ArrowLeft, Inbox, Monitor, PenLine, Smartphone, Tablet } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccountMenu } from "@/components/auth/AccountMenu";
import { SubmissionsDialog } from "@/components/forms/SubmissionsDialog";
import { Select } from "@/components/ui/field";
import { Logo } from "@/editor/TopBar";
import { buildPreviewHtml } from "@/editor/preview/preview-html";
import { PreviewViewport } from "@/editor/preview/PreviewViewport";
import { setAssetToken } from "@/editor/store";
import { useAuth } from "@/lib/auth-client";
import type { ProjectAccess } from "@/lib/roles";

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");

/**
 * The site as visitors will see it, rebuilt each time someone saves in the editor
 * (presence `saved` event). Scroll position and page are kept across updates.
 */
export function LiveView({ projectId: givenId, publicToken }: { projectId?: string; publicToken?: string }) {
  /** Public preview link (`/p/<token>`): no account, read-only, nothing but the site. */
  const isPublic = !!publicToken;
  const [projectId, setProjectId] = useState(givenId ?? "");
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pageId, setPageId] = useState<string | null>(null);
  const [width, setWidth] = useState(DESKTOP_PREVIEW_WIDTH);
  const [connected, setConnected] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [flash, setFlash] = useState(false);
  const [answers, setAnswers] = useState(false);
  const [access, setAccess] = useState<ProjectAccess | null>(null);
  const [html, setHtml] = useState("");
  const scrollY = useRef(0);
  const clientId = useMemo(randomId, []);
  const me = useAuth((s) => s.status?.user);
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);

  const fetchProject = useCallback(async (isUpdate: boolean) => {
    const r = await fetch(publicToken ? `/api/public/${publicToken}` : `/api/projects/${projectId}`, { cache: "no-store" });
    if (!r.ok) {
      setError(r.status === 404
        ? publicToken ? "Ce lien d’aperçu n’est plus valable (expiré ou révoqué)." : "Ce site n’existe pas ou n’est pas partagé avec vous."
        : "Chargement impossible.");
      return;
    }
    try {
      const data = await r.json();
      if (publicToken) {
        setAssetToken(data.assetToken ?? null);
        setExpiresAt(data.expiresAt ? new Date(data.expiresAt) : null);
      }
      const p = loadProject(publicToken ? data.project : data);
      setProjectId(p.id);
      setProject(p);
      setUpdatedAt(new Date(p.updatedAt));
      if (isUpdate) {
        setFlash(true);
        setTimeout(() => setFlash(false), 2000);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Projet invalide");
    }
  }, [projectId, publicToken]);

  // Access level, asset token, then the project.
  useEffect(() => {
    void (async () => {
      if (isPublic) {
        await fetchProject(false);
        return;
      }
      const status = await useAuth.getState().refresh();
      if (status?.user?.role === "client") {
        const list = (await fetch("/api/projects").then((r) => (r.ok ? r.json() : []))) as { id: string; access?: ProjectAccess }[];
        setAccess(list.find((p) => p.id === projectId)?.access ?? null);
      } else setAccess("owner");
      const t = await fetch(`/api/auth/asset-token?projectId=${encodeURIComponent(projectId)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      setAssetToken(t?.token ?? null);
      await fetchProject(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per project / link
  }, [givenId, publicToken]);

  // Live updates: the editors' saves arrive through the presence stream.
  useEffect(() => {
    let es: EventSource | null = null;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const open = () => {
      const q = new URLSearchParams({ client: clientId, guest: clientId, name: "Vue client", color: "#64748b" });
      es = new EventSource(publicToken ? `/api/public/${publicToken}/live` : `/api/projects/${givenId}/presence?${q}`);
      es.addEventListener(publicToken ? "ready" : "me", () => setConnected(true));
      es.addEventListener("saved", () => void fetchProject(true));
      es.onerror = () => {
        setConnected(false);
        if (es?.readyState === EventSource.CLOSED && !stopped) {
          retry = setTimeout(() => { void fetchProject(true); open(); }, 3000);
        }
      };
    };
    open();
    return () => {
      stopped = true;
      if (retry) clearTimeout(retry);
      es?.close();
    };
  }, [givenId, publicToken, clientId, fetchProject]);

  const page = project?.pages.find((p) => p.id === pageId) ?? project?.pages.find((p) => p.isHome) ?? project?.pages[0];

  // Tell the editors which page the client is looking at (also keeps the presence alive).
  useEffect(() => {
    if (!page || isPublic) return;
    const send = () => void fetch(`/api/projects/${projectId}/presence`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client: clientId, guest: clientId, pageId: page.id, viewportWidth: width, cursor: null }),
    }).catch(() => {});
    const first = setTimeout(send, 500);
    const timer = setInterval(send, 25_000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [projectId, clientId, page, width, connected, isPublic]);

  useEffect(() => {
    if (project && page) setHtml(buildPreviewHtml(project, page, window.location.origin, { scrollY: scrollY.current }));
  }, [project, page]);

  // Messages from the sandboxed page: internal links and scroll position.
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== "null") return;
      if (e.data?.type === "sf-scroll" && typeof e.data.y === "number") scrollY.current = e.data.y;
      if (e.data?.type === "sf-navigate" && project) {
        const target = project.pages.find((p) => p.path === e.data.path);
        if (target) {
          scrollY.current = 0;
          setPageId(target.id);
        }
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [project]);

  const viewports = useMemo(() => [
    { id: "desktop", label: "Ordinateur", width: DESKTOP_PREVIEW_WIDTH, icon: Monitor },
    ...(project?.breakpoints ?? []).map((b, i, all) => ({ id: b.id, label: b.label, width: b.previewWidth, icon: i === all.length - 1 ? Smartphone : Tablet })),
  ], [project]);

  if (error) {
    return (
      <main className="grid min-h-screen place-items-center bg-bg p-6 text-center">
        <div>
          <p className="text-sm">{error}</p>
          {!isPublic && <Link href="/" className="mt-3 inline-block text-xs font-medium text-accent hover:underline">Retour à l’accueil</Link>}
        </div>
      </main>
    );
  }

  const canEdit = access === "owner" || access === "editor";
  return (
    <main className="flex h-screen flex-col bg-canvas" data-testid="live-view">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-4">
        {isPublic
          ? <Logo className="size-5" />
          : <Link href="/" aria-label="Accueil" className="flex items-center gap-2 text-fg-2 hover:text-fg"><ArrowLeft className="size-4" /><Logo className="size-5" /></Link>}
        <span className="truncate text-sm font-semibold">{project?.name ?? "…"}</span>
        {isPublic && <span className="rounded bg-accent-soft px-1.5 py-0.5 text-2xs font-medium text-accent" data-testid="public-badge">Aperçu</span>}
        <span className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-2xs font-medium transition-colors ${flash ? "bg-ok/15 text-ok" : connected ? "bg-panel-3 text-fg-2" : "bg-panel-3 text-muted"}`} data-testid="live-status">
          <span className={`size-1.5 rounded-full ${connected ? "animate-pulse bg-ok" : "bg-muted"}`} />
          {flash ? "Mis à jour" : connected ? "En direct" : "Reconnexion…"}
        </span>
        {updatedAt && <span className="hidden text-2xs text-muted md:inline">Dernière modification : {updatedAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</span>}
        {expiresAt && <span className="hidden text-2xs text-muted lg:inline">· lien valable jusqu’au {expiresAt.toLocaleDateString("fr-FR")}</span>}

        <div className="ml-auto flex items-center gap-2">
          {project && project.pages.length > 1 && (
            <Select aria-label="Page" className="h-7 w-40" value={page?.id ?? ""} onChange={(e) => { scrollY.current = 0; setPageId(e.target.value); }} data-testid="live-page">
              {project.pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          )}
          <div className="flex rounded-lg bg-panel-3 p-0.5" role="group" aria-label="Taille d’écran">
            {viewports.map((v) => (
              <button key={v.id} type="button" title={`${v.label} · ${v.width} px`} aria-label={v.label} aria-pressed={width === v.width}
                onClick={() => setWidth(v.width)}
                className={`rounded-md p-1.5 ${width === v.width ? "bg-panel text-fg shadow-sm" : "text-muted hover:text-fg"}`}>
                <v.icon className="size-3.5" />
              </button>
            ))}
          </div>
          {access && (
            <button type="button" onClick={() => setAnswers(true)} className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs text-fg-2 hover:bg-panel-3 hover:text-fg" data-testid="live-answers">
              <Inbox className="size-3.5" /> Réponses
            </button>
          )}
          {canEdit && (
            <Link href={`/editor/${projectId}`} className="flex h-7 items-center gap-1.5 rounded-lg bg-accent px-2.5 text-xs font-medium text-white hover:opacity-90">
              <PenLine className="size-3.5" /> Modifier
            </Link>
          )}
          {me && <AccountMenu />}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col p-4">
        {html ? <PreviewViewport html={html} width={width} title={`Site ${project?.name ?? ""} en direct`} /> : null}
      </div>
      {access && (
        <SubmissionsDialog projectId={projectId} open={answers} onOpenChange={setAnswers} canDelete={canEdit} canConfigure={access === "owner"} />
      )}
    </main>
  );
}
