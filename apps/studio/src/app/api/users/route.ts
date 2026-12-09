import { z } from "zod";
import { ROLES, createUser, loadUsers, publicUser } from "@/lib/server/auth";
import { handle, json, readJsonBody, requireAdmin, requireUser } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Team members (names and colours are shown next to live cursors). */
export async function GET(req: Request) {
  return handle(async () => {
    const me = await requireUser(req);
    // Client accounts do not see the team list.
    if (me?.role === "client") return json({ users: [publicUser(me)] });
    return json({ users: (await loadUsers()).map(publicUser) });
  });
}

const zBody = z.object({
  name: z.string().trim().min(1).max(60),
  username: z.string().trim().min(2).max(32),
  password: z.string().min(1).max(200),
  role: z.enum(ROLES),
});

export async function POST(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin(req);
    if (!admin) return json({ error: "Crée d'abord le compte administrateur." }, { status: 400 });
    const user = await createUser(zBody.parse(await readJsonBody(req)));
    return json({ user: publicUser(user) }, { status: 201 });
  });
}
