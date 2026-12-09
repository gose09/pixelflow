import { ID_RE } from "@studioflow/core";
import { clientKey } from "@/lib/server/auth";
import {
  MAX_BODY_BYTES, addSubmission, allowSubmission, cleanFields, formName, readFormsConfig, sendWebhook, validWebhook,
} from "@/lib/server/forms";
import { notifySubmission } from "@/lib/server/presence";
import { repo } from "@/lib/server/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public form endpoint used by published sites: `<form method="post" action=".../api/f/<projectId>?form=contact">`.
 * Accepts url-encoded, multipart (text fields only) and JSON bodies. Plain HTML posts get a
 * small thank-you page; `fetch` calls (Accept: application/json) get JSON. Open to any origin
 * (the site is hosted elsewhere): see `PUBLIC_FORMS` in lib/server/guard.ts.
 */
type Ctx = { params: Promise<{ id: string }> };

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Accept", "Access-Control-Max-Age": "86400" };

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const url = new URL(req.url);
  const wantsJson = (req.headers.get("accept") ?? "").includes("application/json");
  const referer = safeHttpUrl(req.headers.get("referer"));
  const reply = (status: number, message: string) =>
    wantsJson
      ? Response.json(status < 300 ? { ok: true } : { error: message }, { status, headers: CORS })
      : new Response(page(status < 300, message, referer), { status, headers: { ...CORS, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

  if (!ID_RE.test(id) || !(await repo().get(id).catch(() => null))) return reply(404, "Ce formulaire n’existe pas (ou plus).");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return reply(413, "Message trop long.");
  if (!allowSubmission(`${clientKey(req)}|${id}`)) return reply(429, "Trop d’envois en peu de temps. Réessayez dans quelques minutes.");

  const buf = await req.arrayBuffer();
  if (buf.byteLength > MAX_BODY_BYTES) return reply(413, "Message trop long.");
  const type = (req.headers.get("content-type") ?? "").toLowerCase();
  let entries: Iterable<[string, unknown]>;
  try {
    if (type.includes("application/json")) {
      const data: unknown = JSON.parse(new TextDecoder().decode(buf));
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("not an object");
      entries = Object.entries(data);
    } else if (type.includes("multipart/form-data")) {
      entries = (await new Response(buf, { headers: { "content-type": type } }).formData()).entries();
    } else {
      entries = new URLSearchParams(new TextDecoder().decode(buf)).entries();
    }
  } catch {
    return reply(400, "Formulaire illisible.");
  }

  const { fields, spam } = cleanFields(entries);
  if (spam) return reply(200, "Merci !");
  if (!Object.keys(fields).length) return reply(400, "Le formulaire est vide.");
  const sub = await addSubmission(id, { form: formName(url.searchParams.get("form")), page: referer ?? undefined, fields });
  const { webhook } = await readFormsConfig(id);
  if (webhook && validWebhook(webhook)) sendWebhook(webhook, id, sub);
  notifySubmission(id);
  return reply(200, "Merci ! Votre message a bien été envoyé.");
}

function safeHttpUrl(v: string | null): string | null {
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href.slice(0, 500) : null;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function page(ok: boolean, message: string, back: string | null): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${ok ? "Message envoyé" : "Envoi impossible"}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#f4f4f5;color:#18181b}
main{max-width:420px;margin:24px;padding:32px;border-radius:16px;background:#fff;box-shadow:0 10px 30px #0001;text-align:center}
h1{font-size:22px;margin:0 0 8px}p{color:#52525b;margin:0 0 20px}a{display:inline-block;padding:10px 18px;border-radius:10px;background:#18181b;color:#fff;text-decoration:none;font-weight:600}</style>
</head><body><main><h1>${ok ? "✓ Envoyé" : "Envoi impossible"}</h1><p>${esc(message)}</p>${back ? `<a href="${esc(back)}">Retour au site</a>` : ""}</main></body></html>`;
}
