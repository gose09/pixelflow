import { createProject, importProjectJson } from "@studioflow/core";
import { z } from "zod";
import { handle, json, readJsonBody } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";

export async function GET() {
  return handle(async () => json(await repo().list()));
}

const zCreate = z.union([
  z.object({ name: z.string().trim().min(1).max(120) }),
  z.object({ import: z.unknown() }),
]);

export async function POST(req: Request) {
  return handle(async () => {
    const body = zCreate.parse(await readJsonBody(req));
    let project;
    if ("import" in body) {
      const imported = importProjectJson(body.import);
      // Imported documents get a fresh id so they never overwrite an existing project.
      project = { ...imported, id: createProject("x").id, name: `${imported.name}` };
    } else {
      project = createProject(body.name);
    }
    return json(await repo().create(project), { status: 201 });
  });
}
