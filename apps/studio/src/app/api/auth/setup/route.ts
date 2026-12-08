import { timingSafeEqual } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";
import { defaultDataDir } from "@studioflow/storage";
import { z } from "zod";
import {
  clientKey, createSessionToken, createUser, loadUsers, loginBlocked, publicUser, recordLogin, sessionCookie, setupCode, setupCodeRequired,
} from "@/lib/server/auth";
import { handle, json, readJsonBody } from "@/lib/server/http";

const zBody = z.object({
  name: z.string().trim().min(1).max(60),
  username: z.string().trim().min(2).max(32),
  password: z.string().min(1).max(200),
  code: z.string().trim().max(40).optional(),
});

/** First account: becomes administrator and turns authentication on. */
export async function POST(req: Request) {
  return handle(async () => {
    if ((await loadUsers()).length) return json({ error: "Un compte existe déjà : connecte-toi." }, { status: 409 });
    const body = zBody.parse(await readJsonBody(req));
    if (setupCodeRequired()) {
      const key = clientKey(req);
      const wait = loginBlocked(key);
      if (wait) return json({ error: `Trop d'essais. Réessaie dans ${wait} s.` }, { status: 429 });
      const expected = Buffer.from(await setupCode());
      const got = Buffer.from((body.code ?? "").replace(/\s/g, ""));
      const ok = got.length === expected.length && timingSafeEqual(got, expected);
      recordLogin(key, ok);
      if (!ok) return json({ error: "Code d'installation incorrect (il est affiché dans les journaux du serveur)." }, { status: 403 });
    }
    const user = await createUser({ name: body.name, username: body.username, password: body.password, role: "admin" });
    await rm(path.join(defaultDataDir(), "settings", "setup-code"), { force: true });
    const res = json({ user: publicUser(user) });
    res.headers.append("Set-Cookie", sessionCookie(await createSessionToken(user), req));
    return res;
  });
}

/** Make sure the code is generated (and logged) as soon as the setup page is shown. */
export async function GET() {
  return handle(async () => {
    if (setupCodeRequired() && !(await loadUsers()).length) await setupCode();
    return json({ ok: true });
  });
}
