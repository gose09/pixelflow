import { NextResponse, type NextRequest } from "next/server";

/**
 * Local-mode protection (V1 has no user accounts, see docs/SECURITY.md):
 *  - DNS-rebinding guard: only loopback Host headers are served.
 *  - CSRF guard: state-changing API calls must come from the same origin.
 */
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function proxy(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  const allowRemote = process.env.STUDIOFLOW_ALLOW_REMOTE === "1";
  if (!allowRemote && !LOOPBACK.test(host)) {
    return new NextResponse("StudioFlow en mode local n’accepte que les hôtes locaux (127.0.0.1, localhost)", { status: 403 });
  }
  if (req.nextUrl.pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    const site = req.headers.get("sec-fetch-site");
    const sameOrigin = origin ? new URL(origin).host === host : site === "same-origin" || site === null;
    if (!sameOrigin) return NextResponse.json({ error: "Requête d'une autre origine bloquée" }, { status: 403 });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
