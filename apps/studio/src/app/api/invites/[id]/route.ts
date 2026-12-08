import { HttpError, handle, json, requireAdmin } from "@/lib/server/http";
import { INVITE_ID_RE, deleteInvite } from "@/lib/server/invites";

/** Revoke a link. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireAdmin(req);
    const { id } = await ctx.params;
    if (!INVITE_ID_RE.test(id) || !(await deleteInvite(id))) throw new HttpError(404, "Invitation introuvable");
    return json({ ok: true });
  });
}
