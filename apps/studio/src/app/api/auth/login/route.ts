import { z } from "zod";
import {
  clientKey, createSessionToken, hashPassword, loadUsers, loginBlocked, publicUser, recordLogin, sessionCookie, verifyPassword,
} from "@/lib/server/auth";
import { handle, json, readJsonBody } from "@/lib/server/http";

const zBody = z.object({ username: z.string().trim().min(1).max(64), password: z.string().min(1).max(200) });

/** Hash used to spend the same time when the username does not exist. */
let dummy: Promise<string> | null = null;

export async function POST(req: Request) {
  return handle(async () => {
    const key = clientKey(req);
    const wait = loginBlocked(key);
    if (wait) return json({ error: `Trop d'essais. Réessaie dans ${wait} s.` }, { status: 429 });
    const { username, password } = zBody.parse(await readJsonBody(req));
    const user = (await loadUsers()).find((u) => u.username === username.toLowerCase());
    dummy ??= hashPassword("studioflow-dummy-password");
    const ok = await verifyPassword(password, user?.passwordHash ?? (await dummy));
    recordLogin(key, ok && !!user);
    if (!ok || !user) return json({ error: "Identifiant ou mot de passe incorrect" }, { status: 401 });
    const res = json({ user: publicUser(user) });
    res.headers.append("Set-Cookie", sessionCookie(await createSessionToken(user), req));
    return res;
  });
}
