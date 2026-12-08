import { authEnabled, loadUsers, publicUser, setupCodeRequired, userFromRequest } from "@/lib/server/auth";
import { handle, json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    const users = await loadUsers();
    const user = await userFromRequest(req);
    return json({
      enabled: await authEnabled(),
      needsSetup: users.length === 0,
      setupCodeRequired: users.length === 0 && setupCodeRequired(),
      user: user ? publicUser(user) : null,
    });
  });
}
