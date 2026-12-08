import { NextResponse, type NextRequest } from "next/server";
import { guard } from "@/lib/server/guard";

/** Request guard (Node.js runtime): host, CSRF and accounts. See `lib/server/guard.ts`. */
export async function proxy(req: NextRequest) {
  return (await guard(req)) ?? NextResponse.next();
}

/**
 * Large uploads (Claude conversations with screenshots, videos, desktop releases)
 * are excluded: Next.js would truncate their body at 10 MB. Those routes call
 * `guard` themselves (keep in sync with SELF_GUARDED).
 */
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/ai/chat|api/desktop/releases|api/projects/[^/]+/assets).*)"],
};
