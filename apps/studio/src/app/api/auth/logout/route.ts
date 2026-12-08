import { clearSessionCookie } from "@/lib/server/auth";
import { json } from "@/lib/server/http";

export function POST(req: Request) {
  const res = json({ ok: true });
  res.headers.append("Set-Cookie", clearSessionCookie(req));
  return res;
}
