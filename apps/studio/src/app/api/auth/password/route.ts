import { z } from "zod";
import { createSessionToken, hashPassword, loadUsers, saveUsers, sessionCookie, validatePassword, verifyPassword } from "@/lib/server/auth";
import { HttpError, handle, json, readJsonBody, requireUser } from "@/lib/server/http";

const zBody = z.object({ current: z.string().min(1).max(200), next: z.string().min(1).max(200) });

/** Change my password; my other sessions are signed out. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireUser(req);
    if (!me) throw new HttpError(400, "Aucun compte : crée d'abord un compte administrateur.");
    const { current, next } = zBody.parse(await readJsonBody(req));
    if (!(await verifyPassword(current, me.passwordHash))) throw new HttpError(400, "Mot de passe actuel incorrect");
    const err = validatePassword(next);
    if (err) throw new HttpError(400, err);
    const users = await loadUsers();
    const updated = { ...me, passwordHash: await hashPassword(next), sessionVersion: me.sessionVersion + 1 };
    await saveUsers(users.map((u) => (u.id === me.id ? updated : u)));
    const res = json({ ok: true });
    res.headers.append("Set-Cookie", sessionCookie(await createSessionToken(updated), req));
    return res;
  });
}
