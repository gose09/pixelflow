import Anthropic from "@anthropic-ai/sdk";
import { existsSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { AI_MODEL, KEY_RE, deleteApiKey, maskKey, readApiKey, saveApiKey } from "@/lib/server/ai-config";
import { handle, json, readJsonBody, requireAdmin } from "@/lib/server/http";

/** Command that registers this install's MCP server in Claude Code (subscription users). */
function mcpCommand(): string {
  let dir = process.cwd();
  for (let i = 0; i < 4 && !existsSync(path.join(dir, "pnpm-workspace.yaml")); i++) dir = path.dirname(dir);
  const root = existsSync(path.join(dir, "pnpm-workspace.yaml")) ? dir : "/chemin/vers/pixelflow";
  return `claude mcp add studioflow -- pnpm -s --dir ${root.includes(" ") ? JSON.stringify(root) : root} mcp`;
}

export async function GET() {
  return handle(async () => {
    const { key, source } = await readApiKey();
    return json({ configured: !!key, source, hint: key ? maskKey(key) : null, model: AI_MODEL, mcpCommand: mcpCommand() });
  });
}

const zBody = z.object({ apiKey: z.string().trim().regex(KEY_RE, "Format de clé inattendu (elle commence par sk-ant-)") });

export async function POST(req: Request) {
  return handle(async () => {
    await requireAdmin(req);
    const { apiKey } = zBody.parse(await readJsonBody(req));
    // Check the key against the API before storing it.
    try {
      await new Anthropic({ apiKey, maxRetries: 1, timeout: 20_000 }).models.retrieve(AI_MODEL);
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) return json({ error: "Clé refusée par Anthropic. Vérifie-la dans la console." }, { status: 400 });
      if (e instanceof Anthropic.PermissionDeniedError) return json({ error: "Cette clé n'a pas accès au modèle." }, { status: 400 });
      if (e instanceof Anthropic.APIError) return json({ error: `Anthropic a répondu ${e.status ?? "une erreur"} : ${e.message}` }, { status: 502 });
      return json({ error: "Impossible de joindre api.anthropic.com. Vérifie ta connexion." }, { status: 502 });
    }
    await saveApiKey(apiKey);
    return json({ configured: true, source: "file", hint: maskKey(apiKey), model: AI_MODEL });
  });
}

export async function DELETE(req: Request) {
  return handle(async () => {
    await requireAdmin(req);
    await deleteApiKey();
    const { key, source } = await readApiKey();
    return json({ configured: !!key, source, hint: key ? maskKey(key) : null, model: AI_MODEL });
  });
}
