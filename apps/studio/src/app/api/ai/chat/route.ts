import Anthropic from "@anthropic-ai/sdk";
import type {
  BetaContentBlockParam, BetaImageBlockParam, BetaMessageParam, BetaToolResultBlockParam, BetaToolUnion, BetaToolUseBlock,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import {
  SITE_AGENT_SYSTEM_PROMPT, SITE_TOOLS, SiteToolError, countInstances, findPage, instanceRootOf, loadProject, pageInstances, runSiteTool,
  siteToolJsonSchema, type Project,
} from "@studioflow/core";
import { z } from "zod";
import { AI_MODEL, readApiKey } from "@/lib/server/ai-config";
import { guard } from "@/lib/server/guard";
import { handle, json, readJsonBody } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_STEPS = 30;
/** Conversations carry screenshots and reference images: allow larger bodies than the default. */
const MAX_BODY_BYTES = 60 * 1024 * 1024;

/** Runs in the browser: the editor renders the page and sends back screenshots. */
const zViewPage = z.object({
  page: z.string().min(1).max(200).optional().describe("Id, route ou nom de la page ; par défaut la page affichée"),
  viewport: z.string().max(40).optional().describe("desktop (défaut), tablet ou mobile"),
});
const VIEW_PAGE: BetaToolUnion = {
  name: "view_page",
  description:
    "Regarde le rendu réel d'une page dans l'éditeur (captures d'écran de haut en bas). " +
    "Utilise-le pour vérifier ton travail après une création ou une refonte, ou quand l'utilisateur parle de l'aspect visuel.",
  input_schema: (({ $schema: _s, ...rest }) => ({ ...rest, type: "object" as const }))(z.toJSONSchema(zViewPage) as Record<string, unknown>),
};

const TOOLS: BetaToolUnion[] = [
  ...SITE_TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: siteToolJsonSchema(t),
    // Page code can be long: stream it as it is generated; inputs are validated by zod before running.
    eager_input_streaming: true,
  })),
  VIEW_PAGE,
];

/** Tools allowed in critique mode: Claude observes, never edits. */
const READ_ONLY_TOOLS = new Set(["list_pages", "read_page", "view_page"]);

const zImage = z.object({
  media_type: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]),
  // ≤ 5 Mo once decoded (API limit per image).
  data: z.string().min(16).max(6_900_000).regex(/^[A-Za-z0-9+/]+={0,2}$/, "image base64 invalide"),
});
type Image = z.infer<typeof zImage>;

const zBody = z
  .object({
    project: z.record(z.string(), z.unknown()),
    pageId: z.string().max(80),
    selection: z.array(z.string().max(80)).max(50).default([]),
    /** Conversation so far, exactly as returned by previous calls (thinking blocks included). */
    history: z.array(z.record(z.string(), z.unknown())).max(400).default([]),
    message: z.string().trim().min(1).max(20_000).optional(),
    /** "critique": design review, read-only tools only. */
    mode: z.enum(["build", "critique"]).default("build"),
    /** Reference images joined to the message (screenshot of a site, mockup…). */
    attachments: z.array(zImage).max(8).default([]),
    /** Continue a turn paused for screenshots taken by the editor. */
    resume: z
      .object({
        results: z.array(z.record(z.string(), z.unknown())).max(50),
        captures: z
          .array(
            z.object({
              tool_use_id: z.string().max(200),
              images: z.array(zImage).max(8).default([]),
              width: z.number().int().min(100).max(5000).optional(),
              truncated: z.boolean().optional(),
              error: z.string().max(500).optional(),
            }),
          )
          .max(10),
      })
      .optional(),
  })
  .refine((b) => !!b.message !== !!b.resume, "message ou resume requis");

interface CaptureRequest { toolUseId: string; pageId: string; viewport: string }

export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "tool"; name: string; ok: boolean; summary: string }
  | { type: "project"; project: Project }
  /** The editor must screenshot these pages, then call again with `resume`. */
  | { type: "capture"; requests: CaptureRequest[] }
  | { type: "done"; history: BetaMessageParam[]; pending?: BetaToolResultBlockParam[] }
  | { type: "error"; message: string };

function context(project: Project, pageId: string, selection: string[]): string {
  const page = project.pages.find((p) => p.id === pageId) ?? project.pages[0]!;
  const selected = selection.map((id) => page.nodes[id]).filter(Boolean).map((n) => {
    const inst = instanceRootOf(page.nodes, n!.id);
    const comp = inst && project.components.find((c) => c.id === page.nodes[inst]!.instance!.componentId);
    return `${n!.name ?? n!.type} (${n!.type}${n!.props.text ? ` « ${n!.props.text.slice(0, 60)} »` : ""}${comp ? `, copie du composant lié « ${comp.name} »` : ""})`;
  });
  const linked = [...new Set(pageInstances(page).map((id) => page.nodes[id]!.instance!.componentId))]
    .map((cid) => project.components.find((c) => c.id === cid))
    .filter(Boolean)
    .map((c) => `${c!.name} (${countInstances(project, c!.id)} copies dans le site)`);
  return [
    `<contexte_editeur>`,
    `Projet : ${project.name}`,
    `Pages : ${project.pages.map((p) => `${p.name} ${p.path}${p.isHome ? " (accueil)" : ""}`).join(", ")}`,
    `Page affichée : ${page.name} (${page.path})`,
    selected.length ? `Éléments sélectionnés : ${selected.join(", ")}` : `Aucun élément sélectionné`,
    linked.length ? `Composants liés sur cette page : ${linked.join(", ")}` : ``,
    `Couleurs de marque : ${Object.entries(project.tokens.colors).map(([k, v]) => `${k}=${v}`).join(", ") || "aucune"}`,
    `</contexte_editeur>`,
  ].filter(Boolean).join("\n");
}

const imageBlock = (img: Image): BetaImageBlockParam => ({ type: "image", source: { type: "base64", media_type: img.media_type, data: img.data } });

export async function POST(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  return handle(async () => {
    const { key } = await readApiKey();
    if (!key) return json({ error: "Connecte d'abord ton compte Claude (clé API)." }, { status: 401 });
    const body = zBody.parse(await readJsonBody(req, MAX_BODY_BYTES));
    let project = loadProject(body.project);
    const client = new Anthropic({ apiKey: key });

    const messages: BetaMessageParam[] = [...(body.history as unknown as BetaMessageParam[])];
    if (body.resume) {
      // Every tool_use of the paused assistant turn must get exactly one result.
      const last = messages[messages.length - 1];
      const uses = last?.role === "assistant" && Array.isArray(last.content) ? last.content.filter((b) => b.type === "tool_use") : [];
      if (!uses.length) return json({ error: "Rien à reprendre" }, { status: 400 });
      const byId = new Map<string, BetaToolResultBlockParam>();
      for (const r of body.resume.results as unknown as BetaToolResultBlockParam[]) if (r.type === "tool_result") byId.set(r.tool_use_id, r);
      for (const c of body.resume.captures) {
        byId.set(c.tool_use_id, c.error || !c.images.length
          ? { type: "tool_result", tool_use_id: c.tool_use_id, content: c.error ?? "Capture impossible", is_error: true }
          : {
              type: "tool_result",
              tool_use_id: c.tool_use_id,
              content: [
                { type: "text", text: `Rendu de la page${c.width ? ` à ${c.width} px de large` : ""} : ${c.images.length} image(s), de haut en bas${c.truncated ? " (bas de page coupé)" : ""}.` },
                ...c.images.map(imageBlock),
              ],
            });
      }
      messages.push({
        role: "user",
        content: uses.map((u) => byId.get((u as BetaToolUseBlock).id) ?? { type: "tool_result", tool_use_id: (u as BetaToolUseBlock).id, content: "Résultat manquant", is_error: true }),
      });
    } else {
      const content: BetaContentBlockParam[] = [
        ...body.attachments.map(imageBlock),
        { type: "text", text: `${context(project, body.pageId, body.selection)}\n\n${body.message}` },
      ];
      messages.push({ role: "user", content });
    }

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
            const captures: CaptureRequest[] = [];
            let mutated = false;
            for (const use of uses) {
              if (use.name === "view_page") {
                const input = zViewPage.safeParse(use.input ?? {});
                try {
                  if (!input.success) throw new SiteToolError("Paramètres invalides");
                  const page = input.data.page ? findPage(project, input.data.page) : project.pages.find((p) => p.id === body.pageId) ?? project.pages[0]!;
                  captures.push({ toolUseId: use.id, pageId: page.id, viewport: input.data.viewport ?? "desktop" });
                  send({ type: "tool", name: use.name, ok: true, summary: `Regarde « ${page.name} »${input.data.viewport && input.data.viewport !== "desktop" ? ` (${input.data.viewport})` : ""}` });
                } catch (e) {
                  const text = e instanceof Error ? e.message : String(e);
                  results.push({ type: "tool_result", tool_use_id: use.id, content: text, is_error: true });
                  send({ type: "tool", name: use.name, ok: false, summary: text.slice(0, 300) });
                }
                continue;
              }
              if (body.mode === "critique" && !READ_ONLY_TOOLS.has(use.name)) {
                const text = "Mode critique : aucune modification. Termine ta critique ; l'utilisateur choisira ce qu'il faut corriger.";
                results.push({ type: "tool_result", tool_use_id: use.id, content: text, is_error: true });
                continue;
              }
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
            if (captures.length) {
              // Pause: the editor renders and screenshots, then resumes with `resume`.
              send({ type: "capture", requests: captures });
              send({ type: "done", history: messages, pending: results });
              return;
            }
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
