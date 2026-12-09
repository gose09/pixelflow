import { LiveView } from "./LiveView";

export const metadata = { title: "Vue en direct · StudioFlow", robots: { index: false } };

/** Read-only live view of a project's site, for clients (see lib/server/access.ts). */
export default async function LivePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return <LiveView projectId={projectId} />;
}
