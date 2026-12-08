import { NextResponse, type NextRequest } from "next/server";
import { assetTokenAllows, authEnabled, loadUsers, remoteAllowed, userFromToken, SESSION_COOKIE } from "@/lib/server/auth";

/**
 * Request guard (runs on the Node.js runtime):
 *  - DNS-rebinding guard: only loopback hosts unless STUDIOFLOW_ALLOW_REMOTE=1 (homelab).
 *  - CSRF guard: state-changing API calls must come from the same origin.
 *  - Accounts: once enabled (an account exists, or remote access), every page and API
 *    needs a valid session cookie, except the login/setup flow and public files.
 */
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

const PUBLIC_PAGES = new Set(["/login", "/setup"]);
const PUBLIC_API = new Set(["/api/auth/login", "/api/auth/setup", "/api/auth/status", "/api/health"]);
/** Static vendor scripts and the desktop update feed (read by the desktop app, without cookies). */
const PUBLIC_PREFIXES = ["/vendor/", "/api/desktop/updates/", "/icon", "/apple-icon"];
const ASSET_RE = /^\/api\/projects\/([A-Za-z0-9_-]{1,64})\/assets\/[^/]+$/;

export async function proxy(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  const { pathname } = req.nextUrl;
  if (!remoteAllowed() && !LOOPBACK.test(host)) {
    return new NextResponse("StudioFlow en mode local n’accepte que les hôtes locaux (127.0.0.1, localhost)", { status: 403 });
  }
  if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    const site = req.headers.get("sec-fetch-site");
    const sameOrigin = origin ? new URL(origin).host === host : site === "same-origin" || site === null;
    if (!sameOrigin) return NextResponse.json({ error: "Requête d'une autre origine bloquée" }, { status: 403 });
  }

  if (!(await authEnabled())) return NextResponse.next();
  if (PUBLIC_PAGES.has(pathname) || PUBLIC_API.has(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }
  const user = await userFromToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (user) return NextResponse.next();

  // The sandboxed preview (opaque origin, no cookies) loads assets with a signed token.
  const asset = ASSET_RE.exec(pathname);
  if (asset && req.method === "GET" && (await assetTokenAllows(req.nextUrl.searchParams.get("k"), asset[1]!))) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
  const noAccount = (await loadUsers()).length === 0;
  const url = req.nextUrl.clone();
  url.pathname = noAccount ? "/setup" : "/login";
  url.search = noAccount || pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
