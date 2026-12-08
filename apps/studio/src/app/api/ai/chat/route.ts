import Anthropic from "@anthropic-ai/sdk";
import type { BetaMessageParam, BetaToolResultBlockParam, BetaToolUnion, BetaToolUseBlock } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { SITE_AGENT_SYSTEM_PROMPT, SITE_TOOLS, loadProject, runSiteTool, siteToolJsonSchema, type Project } from "@studioflow/core";
import { z } from "zod";
import { AI_MODEL, readApiKey } from "@/lib/server/ai-config";
import { handle, json, readJsonBody } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_STEPS = 30;

const TOOLS: BetaToolUnion[] = SITE_TOOLS.map((t) => ({
  name: t.name,
  description: t.description,
  input_schema: siteToolJsonSchema(t),
  // Page code can be long: stream it as it is generated; inputs are validated by zod before running.
  eager_input_streaming: true,
}));

const zBody = z.object({
  project: z.record(z.string(), z.unknown()),
  pageId: z.string().max(80),
  selection: z.array(z.string().max(80)).max(50).default([]),
  /** Conversation so far, exactly as returned by previous calls (thinking blocks included). */
  history: z.array(z.record(z.string(), z.unknown())).max(400).default([]),
  message: z.string().trim().min(1).max(20_000),
});

export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "tool"; name: string; ok: boolean; summary: string }
  | { type: "project"; project: Project }
  | { type: "done"; history: BetaMessageParam[] }
  | { type: "error"; message: string };

function context(project: Project, pageId: string, selection: string[]): string {
  const page = project.pages.find((p) => p.id === pageId) ?? project.pages[0]!;
  const selected = selection.map((id) => page.nodes[id]).filter(Boolean).map((n) => `${n!.name ?? n!.type} (${n!.type}${n!.props.text ? ` « ${n!.props.text.slice(0, 60)} »` : ""})`);
  return [
    `<contexte_editeur>`,
    `Projet : ${project.name}`,
    `Pages : ${project.pages.map((p) => `${p.name} ${p.path}${p.isHome ? " (accueil)" : ""}`).join(", ")}`,
    `Page affichée : ${page.name} (${page.path})`,
    selected.length ? `Éléments sélectionnés : ${selected.join(", ")}` : `Aucun élément sélectionné`,
    `Couleurs de marque : ${Object.entries(project.tokens.colors).map(([k, v]) => `${k}=${v}`).join(", ") || "aucune"}`,
    `</contexte_editeur>`,
  ].join("\n");
}

export async function POST(req: Request) {
  return handle(async () => {
    const { key } = await readApiKey();
    if (!key) return json({ error: "Connecte d'abord ton compte Claude (clé API)." }, { status: 401 });
    const body = zBody.parse(await readJsonBody(req));
    let project = loadProject(body.project);
    const client = new Anthropic({ apiKey: key });

    const messages: BetaMessageParam[] = [
      ...(body.history as unknown as BetaMessageParam[]),
      { role: "user", content: `${context(project, body.pageId, body.selection)}\n\n${body.message}` },
    ];

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (e: ChatEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
        let retries = 0;
        try {
          for (let step = 0; step < MAX_STEPS; step++) {
            const s = client.beta.messages.stream(
              {
                model: AI_MODEL,
                max_tokens: 64000,
                thinking: { type: "adaptive" },
                output_config: { effort: "medium" },
                // Refusal fallback chosen by the API, so a declined request is retried on another model.
                betas: ["server-side-fallback-2026-07-01"],
                fallbacks: "default",
                cache_control: { type: "ephemeral" },
                system: SITE_AGENT_SYSTEM_PROMPT,
                tools: TOOLS,
                messages,
              },
              { signal: req.signal },
            );
            s.on("text", (text) => send({ type: "text", text }));
            let msg;
            try {
              msg = await s.finalMessage();
              retries = 0;
            } catch (err) {
              // Unparseable streamed tool input or dropped connection: re-issue the turn; API errors propagate.
              if (err instanceof Anthropic.APIError || req.signal.aborted || retries++ >= 2) throw err;
              continue;
            }

            if (msg.stop_reason === "refusal") {
              send({ type: "text", text: "\n\nJe ne peux pas faire ça." });
              break;
            }
            if (msg.stop_reason === "pause_turn") {
              messages.push({ role: "assistant", content: msg.content });
              continue;
            }
            const uses = msg.content.filter((b): b is BetaToolUseBlock => b.type === "tool_use");
            if (uses.length === 0) {
              messages.push({ role: "assistant", content: msg.content });
              break;
            }
            if (msg.stop_reason === "max_tokens") {
              send({ type: "error", message: "Réponse trop longue, interrompue. Demande une modification plus ciblée." });
              break;
            }
            messages.push({ role: "assistant", content: msg.content });

            const results: BetaToolResultBlockParam[] = [];
            let mutated = false;
            for (const use of uses) {
              const draft = structuredClone(project);
              const r = runSiteTool(draft, use.name, use.input);
              if (r.ok && r.mutated) {
                project = loadProject(draft); // re-validate the whole document after each change
                mutated = true;
              }
              results.push({ type: "tool_result", tool_use_id: use.id, content: r.text, ...(r.ok ? {} : { is_error: true }) });
              send({ type: "tool", name: use.name, ok: r.ok, summary: r.ok ? r.text.split("\n")[0]!.slice(0, 160) : r.text.slice(0, 300) });
            }
            if (mutated) send({ type: "project", project });
            messages.push({ role: "user", content: results });
          }
          send({ type: "done", history: messages });
        } catch (e) {
          if (e instanceof Anthropic.AuthenticationError) send({ type: "error", message: "Clé API refusée. Reconnecte ton compte Claude." });
          else if (e instanceof Anthropic.RateLimitError) send({ type: "error", message: "Limite de débit atteinte, réessaie dans un instant." });
          else if (e instanceof Anthropic.APIError) send({ type: "error", message: `Erreur de l'API Claude (${e.status ?? "?"}) : ${e.message}` });
          else if (!req.signal.aborted) send({ type: "error", message: e instanceof Error ? e.message : String(e) });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
  });
}
