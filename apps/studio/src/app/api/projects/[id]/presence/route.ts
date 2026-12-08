import { ID_RE } from "@studioflow/core";
import { z } from "zod";
import { HttpError, handle, json, readJsonBody, requireUser } from "@/lib/server/http";
import { join, leave, update, type PeerIdentity } from "@/lib/server/presence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const CLIENT_RE = /^[A-Za-z0-9_-]{8,40}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** Who am I: the signed-in user, or (local mode, no accounts) the guest identity the browser chose. */
async function identity(req: Request, url: URL): Promise<PeerIdentity> {
  const user = await requireUser(req);
  if (user) return { id: user.id, name: user.name, color: user.color };
  const name = (url.searchParams.get("name") ?? "").trim().slice(0, 40) || "Invité";
  const color = url.searchParams.get("color") ?? "";
  const guest = url.searchParams.get("guest") ?? "";
  return { id: `guest_${CLIENT_RE.test(guest) ? guest : "x"}`, name, color: COLOR_RE.test(color) ? color : "#64748b" };
}

/** Server-Sent Events: peers, peer, leave, saved, ping. */
export async function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const url = new URL(req.url);
    const clientId = url.searchParams.get("client") ?? "";
    if (!ID_RE.test(id) || !CLIENT_RE.test(clientId)) throw new HttpError(400, "Paramètres invalides");
    const user = await identity(req, url);
    const encoder = new TextEncoder();
    let closed = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (event: string, data: unknown) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
          } catch {
            closed = true;
          }
        };
        const close = () => {
          if (closed) return;
          closed = true;
          try { controller.close(); } catch { /* already closed */ }
        };
        join({ clientId, projectId: id, user, send, close });
        send("me", user);
        req.signal.addEventListener("abort", () => {
          leave(clientId);
          close();
        });
      },
      cancel() {
        closed = true;
        leave(clientId);
      },
    });
    return new Response(stream, {
      headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no", Connection: "keep-alive" },
    });
  });
}

const zUpdate = z.object({
  client: z.string().regex(CLIENT_RE),
  guest: z.string().regex(CLIENT_RE).optional(),
  pageId: z.string().regex(ID_RE).nullable().optional(),
  cursor: z.object({ x: z.number().finite().min(-1e5).max(1e5), y: z.number().finite().min(-1e5).max(1e6) }).nullable().optional(),
  selection: z.array(z.string().regex(ID_RE)).max(50).optional(),
  viewportWidth: z.number().int().min(100).max(10_000).nullable().optional(),
});

export async function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const body = zUpdate.parse(await readJsonBody(req, 16_384));
    const user = await requireUser(req);
    const userId = user ? user.id : `guest_${body.guest ?? "x"}`;
    const { client, guest: _g, ...patch } = body;
    void _g;
    const ok = update(id, client, userId, patch);
    return json({ ok }, { status: ok ? 200 : 409 });
  });
}
