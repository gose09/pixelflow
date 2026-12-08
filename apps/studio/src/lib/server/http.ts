import "server-only";
import { ProjectValidationError } from "@studioflow/core";
import { ConflictError, NotFoundError, UploadError } from "@studioflow/storage";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError, authEnabled, userFromRequest, type StoredUser } from "./auth";

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

/** Map domain errors to HTTP responses without leaking internals. */
export function handle(fn: () => Promise<Response>): Promise<Response> {
  return fn().catch((e: unknown) => {
    if (e instanceof NotFoundError) return json({ error: e.message || "Not found" }, { status: 404 });
    if (e instanceof ConflictError) return json({ error: e.message, updatedAt: e.currentUpdatedAt }, { status: 409 });
    if (e instanceof ProjectValidationError) return json({ error: e.message, issues: e.issues }, { status: 422 });
    if (e instanceof UploadError) return json({ error: e.message }, { status: 415 });
    if (e instanceof HttpError) return json({ error: e.message }, { status: e.status });
    if (e instanceof AuthError) return json({ error: e.message }, { status: 400 });
    if (e instanceof ZodError) return json({ error: "Requête invalide", issues: e.issues.map((i) => i.message) }, { status: 400 });
    if (e instanceof SyntaxError) return json({ error: "JSON mal formé" }, { status: 400 });
    console.error(e);
    return json({ error: "Erreur interne" }, { status: 500 });
  });
}

const MAX_JSON_BYTES = 10 * 1024 * 1024;
export async function readJsonBody(req: Request, maxBytes = MAX_JSON_BYTES): Promise<unknown> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new SyntaxError("too large");
  const text = await req.text();
  if (text.length > maxBytes) throw new SyntaxError("too large");
  return JSON.parse(text);
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * The signed-in user. Without accounts (local mode) returns null: the local
 * owner may do everything.
 */
export async function requireUser(req: Request): Promise<StoredUser | null> {
  if (!(await authEnabled())) return null;
  const user = await userFromRequest(req);
  if (!user) throw new HttpError(401, "Connexion requise");
  return user;
}

export async function requireAdmin(req: Request): Promise<StoredUser | null> {
  const user = await requireUser(req);
  if (user && user.role !== "admin") throw new HttpError(403, "Réservé aux administrateurs");
  return user;
}
