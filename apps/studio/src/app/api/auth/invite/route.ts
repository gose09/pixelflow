import { z } from "zod";
import { clientKey, createSessionToken, createUser, loginBlocked, publicUser, recordLogin, sessionCookie } from "@/lib/server/auth";
import { handle, json, readJsonBody } from "@/lib/server/http";
import { consumeInvite, findInvite } from "@/lib/server/invites";
import { setProjectAccess } from "@/lib/server/access";

export const dynamic = "force-dynamic";

const INVALID = "Ce lien d'invitation n'est plus valable (déjà utilisé, révoqué ou expiré). Demande-en un nouveau à un administrateur.";

function blocked(req: Request) {
  const wait = loginBlocked(clientKey(req));
  return wait ? json({ error: `Trop d'essais. Réessaie dans ${wait} s.` }, { status: 429 }) : null;
}

/** Public: what an invitation link grants (shown before the form). */
export async function GET(req: Request) {
  return handle(async () => {
    const stop = blocked(req);
    if (stop) return stop;
    const invite = await findInvite(new URL(req.url).searchParams.get("token") ?? "");
    recordLogin(clientKey(req), !!invite);
    if (!invite) return json({ error: INVALID }, { status: 404 });
    return json({ role: invite.role, name: invite.name ?? "", expiresAt: invite.expiresAt });
  });
}

const zBody = z.object({
  token: z.string().max(100),
  name: z.string().trim().min(1).max(60),
  username: z.string().trim().min(2).max(32),
  password: z.string().min(1).max(200),
});

/** Public: create the account from a valid link and sign in. The link is then spent. */
export async function POST(req: Request) {
  return handle(async () => {
    const stop = blocked(req);
    if (stop) return stop;
    const body = zBody.parse(await readJsonBody(req));
    const user = await consumeInvite(body.token, async (invite) => {
      const created = await createUser({ name: body.name, username: body.username, password: body.password, role: invite.role });
      if (invite.project && created.role === "client") await setProjectAccess(invite.project.id, created.id, invite.project.access);
      return created;
    });
    recordLogin(clientKey(req), !!user);
    if (!user) return json({ error: INVALID }, { status: 404 });
    const res = json({ user: publicUser(user) }, { status: 201 });
    res.headers.append("Set-Cookie", sessionCookie(await createSessionToken(user), req));
    return res;
  });
}
