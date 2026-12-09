import { createAssetToken, authEnabled } from "@/lib/server/auth";
import { handle, json } from "@/lib/server/http";
import { resolveLink } from "@/lib/server/public-links";
import { repo } from "@/lib/server/repo";

export const dynamic = "force-dynamic";

/** Public preview link: the project (read-only) and a token for its images. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    const { token } = await params;
    const link = await resolveLink(token);
    const project = link && (await repo().get(link.projectId));
    if (!link || !project) return json({ error: "Ce lien d’aperçu n’est plus valable." }, { status: 404, headers: { "X-Robots-Tag": "noindex" } });
    // Settings that only matter to the team are left out.
    const { settings, ...rest } = project;
    return json(
      { project: { ...rest, settings: { ...settings, library: undefined, template: undefined } }, assetToken: (await authEnabled()) ? await createAssetToken(project.id) : null, expiresAt: link.expiresAt },
      { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
    );
  });
}
