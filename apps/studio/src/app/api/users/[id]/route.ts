import { z } from "zod";
import { forgetUser } from "@/lib/server/access";
import { ROLES, hashPassword, loadUsers, publicUser, saveUsers, validatePassword } from "@/lib/server/auth";
import { HttpError, handle, json, readJsonBody, requireAdmin } from "@/lib/server/http";

const zPatch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  role: z.enum(ROLES).optional(),
  password: z.string().min(1).max(200).optional(),
});

async function target(id: string) {
  const users = await loadUsers();
  const user = users.find((u) => u.id === id);
  if (!user) throw new HttpError(404, "Utilisateur introuvable");
  return { users, user };
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireAdmin(req);
    const { id } = await ctx.params;
    const patch = zPatch.parse(await readJsonBody(req));
    const { users, user } = await target(id);
    const next = { ...user };
    if (patch.name) next.name = patch.name;
    if (patch.role && patch.role !== user.role) {
      if (user.role === "admin" && users.filter((u) => u.role === "admin").length === 1) throw new HttpError(400, "Il faut garder au moins un administrateur");
      next.role = patch.role;
    }
    if (patch.password) {
      const err = validatePassword(patch.password);
      if (err) throw new HttpError(400, err);
      next.passwordHash = await hashPassword(patch.password);
      next.sessionVersion = user.sessionVersion + 1; // signs the user out everywhere
    }
    await saveUsers(users.map((u) => (u.id === id ? next : u)));
    return json({ user: publicUser(next) });
  });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const me = await requireAdmin(req);
    const { id } = await ctx.params;
    const { users, user } = await target(id);
    if (me?.id === id) throw new HttpError(400, "Tu ne peux pas supprimer ton propre compte");
    if (user.role === "admin" && users.filter((u) => u.role === "admin").length === 1) throw new HttpError(400, "Il faut garder au moins un administrateur");
    await saveUsers(users.filter((u) => u.id !== id));
    await forgetUser(id);
    return json({ ok: true });
  });
}
