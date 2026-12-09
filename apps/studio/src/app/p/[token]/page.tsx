import { LiveView } from "@/app/voir/[projectId]/LiveView";

export const metadata = { title: "Aperçu · StudioFlow", robots: { index: false, follow: false } };

/** Public preview link (no account): the site, live and read-only. See lib/server/public-links.ts. */
export default async function PublicPreviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <LiveView publicToken={token} />;
}
