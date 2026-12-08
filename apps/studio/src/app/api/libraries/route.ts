import { componentHash } from "@studioflow/core";
import { handle, json } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";

export const dynamic = "force-dynamic";

export interface LibrarySummary {
  projectId: string;
  name: string;
  updatedAt: string;
  components: Array<{ id: string; name: string; category: string; variants: number; hash: string }>;
}

/** Projects shared as libraries (settings.library) and their components. */
export async function GET(req: Request) {
  return handle(async () => {
    const exclude = new URL(req.url).searchParams.get("exclude");
    const libraries: LibrarySummary[] = [];
    for (const summary of await repo().list()) {
      if (summary.id === exclude || !summary.library) continue;
      const project = await repo().get(summary.id).catch(() => null);
      if (!project?.settings.library) continue;
      libraries.push({
        projectId: project.id,
        name: project.name,
        updatedAt: project.updatedAt,
        components: project.components.map((c) => ({ id: c.id, name: c.name, category: c.category, variants: c.variants.length, hash: componentHash(c) })),
      });
    }
    libraries.sort((a, b) => a.name.localeCompare(b.name, "fr"));
    return json({ libraries });
  });
}
