import { NextResponse } from "next/server";
import { clientRule } from "./access";
import { assetTokenAllows, authEnabled, cookieFromHeader, loadUsers, remoteAllowed, userFromToken } from "./auth";

/**
 * Request guard shared by `proxy.ts` and the upload routes that the proxy skips
 * (Next.js truncates bodies over 10 MB when a proxy runs, so large uploads are
 * excluded from its matcher and call `guard` themselves):
 *  - DNS-rebinding guard: only loopback hosts unless STUDIOFLOW_ALLOW_REMOTE=1 (homelab).
 *  - CSRF guard: state-changing API calls must come from the same origin.
 *  - Accounts: once enabled (an account exists, or remote access), every page and API
 *    needs a valid session cookie, except the login/setup flow and public files.
 *  - Client accounts only reach the projects shared with them (`access.ts`).
 *  - Public form endpoint `/api/f/<projectId>`: posted to by published sites, from any origin.
 * Returns the response to send instead of the route's, or null to let it run.
 */
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

const PUBLIC_PAGES = new Set(["/login", "/setup"]);
const PUBLIC_API = new Set(["/api/auth/login", "/api/auth/setup", "/api/auth/status", "/api/auth/invite", "/api/health"]);
/** Invitation pages, public preview links (`public-links.ts`: GET only), static vendor scripts, the desktop update feed (read by the desktop app) and icons. */
const PUBLIC_PREFIXES = ["/invitation/", "/p/", "/api/public/", "/vendor/", "/api/desktop/updates/", "/icon", "/apple-icon"];
/** Form answers sent by published sites (hosted anywhere): no session, no same-origin check. */
const PUBLIC_FORMS = /^\/api\/f\/[A-Za-z0-9_-]{1,64}$/;
const ASSET_RE = /^\/api\/projects\/([A-Za-z0-9_-]{1,64})\/assets\/[^/]+$/;

/** Routes excluded from the proxy matcher: they must call `guard` first. */
export const SELF_GUARDED = ["api/ai/chat", "api/desktop/releases", "api/projects/[^/]+/assets"];

export async function guard(req: Request): Promise<Response | null> {
  const host = req.headers.get("host") ?? "";
  const url = new URL(req.url);
  const { pathname } = url;
  if (!remoteAllowed() && !LOOPBACK.test(host)) {
    return new NextResponse("StudioFlow en mode local n’accepte que les hôtes locaux (127.0.0.1, localhost)", { status: 403 });
  }
  if (PUBLIC_FORMS.test(pathname)) return null;
  if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    const site = req.headers.get("sec-fetch-site");
    let sameOrigin: boolean;
    try {
      sameOrigin = origin ? new URL(origin).host === host : site === "same-origin" || site === null;
    } catch {
      sameOrigin = false;
    }
    if (!sameOrigin) return NextResponse.json({ error: "Requête d'une autre origine bloquée" }, { status: 403 });
  }

  if (!(await authEnabled())) return null;
  if (PUBLIC_PAGES.has(pathname) || PUBLIC_API.has(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) return null;
  const user = await userFromToken(cookieFromHeader(req.headers.get("cookie")));
  if (user) {
    if (user.role !== "client") return null;
    const rule = await clientRule(user, pathname, req.method, url.searchParams);
    if (rule.allow) return null;
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: rule.status === 404 ? "Introuvable" : "Accès réservé à l’équipe" }, { status: rule.status });
    }
    const target = new URL(url);
    target.pathname = rule.redirect ?? "/";
    target.search = "";
    return NextResponse.redirect(target);
  }

  // The sandboxed preview (opaque origin, no cookies) loads assets with a signed token.
  const asset = ASSET_RE.exec(pathname);
  if (asset && req.method === "GET" && (await assetTokenAllows(url.searchParams.get("k"), asset[1]!))) return null;

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
  const noAccount = (await loadUsers()).length === 0;
  const target = new URL(url);
  target.pathname = noAccount ? "/setup" : "/login";
  target.search = noAccount || pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + url.search)}`;
  return NextResponse.redirect(target);
}
