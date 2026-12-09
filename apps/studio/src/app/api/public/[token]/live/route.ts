import { HttpError, handle } from "@/lib/server/http";
import { watch } from "@/lib/server/presence";
import { resolveLink } from "@/lib/server/public-links";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-Sent Events for a public preview link: `saved` when the team saves, `ping`. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    const { token } = await params;
    const link = await resolveLink(token);
    if (!link) throw new HttpError(404, "Lien invalide");
    const encoder = new TextEncoder();
    let stop = () => {};
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;
        const send = (event: string, data: unknown) => {
          if (closed) return;
          // A link revoked or expired while open stops at the next event.
          if (link.expiresAt && Date.parse(link.expiresAt) < Date.now()) return close();
          try {
            controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
          } catch {
            close();
          }
        };
        const unwatch = watch(link.projectId, (event, data) => {
          if (event === "ping") void resolveLink(token).then((l) => (l ? send(event, data) : close()));
          else send(event, data);
        });
        const close = () => {
          if (closed) return;
          closed = true;
          unwatch();
          try { controller.close(); } catch { /* already closed */ }
        };
        stop = close;
        send("ready", {});
        req.signal.addEventListener("abort", close);
      },
      cancel() { stop(); },
    });
    return new Response(stream, {
      headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no", Connection: "keep-alive" },
    });
  });
}
