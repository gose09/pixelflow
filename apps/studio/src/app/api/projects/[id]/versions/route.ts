import { z } from "zod";
import { handle, json, readJsonBody } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  return handle(async () => json(await repo().listVersions((await params).id)));
}

export async function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { label } = z.object({ label: z.string().max(80) }).parse(await readJsonBody(req));
    return json(await repo().createVersion((await params).id, label), { status: 201 });
  });
}
