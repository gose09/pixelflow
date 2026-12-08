/**
 * Site-editing tools shared by the in-app Claude assistant (studio API route)
 * and the MCP server (Claude Code). Every tool is a pure operation on a project
 * document: it validates its input, mutates the given project and returns a
 * short text result. Code always goes through the parser (`syncCodeToPage`):
 * the model is the source of truth, nothing is ever executed.
 */
import { z } from "zod";
import { generatePageCode } from "../codegen/jsx";
import { addPage, insertFragment, normalizePath, OperationError, removePage, renamePage, setPagePath } from "../model/operations";
import { PATH_RE, TOKEN_NAME_RE, type Page, type Project } from "../model/schema";
import { syncCodeToPage } from "../parser/sync";
import { reconcileComponents } from "../model/components";
import { TEMPLATES, getTemplate } from "../templates/library";

export class SiteToolError extends Error {}

const zPageRef = z.string().min(1).max(200).describe("Id, route (\"/\", \"/contact\") or name of the page");
const zCode = z.string().min(1).max(200_000);

export interface SiteTool<S extends z.ZodObject = z.ZodObject> {
  name: string;
  description: string;
  schema: S;
  /** False for read-only tools. */
  mutates: boolean;
  run(project: Project, input: z.infer<S>): string;
}

function tool<S extends z.ZodObject>(t: SiteTool<S>): SiteTool<S> {
  return t;
}

export function findPage(project: Project, ref: string): Page {
  const r = ref.trim();
  const lower = r.toLowerCase();
  const page =
    project.pages.find((p) => p.id === r) ??
    project.pages.find((p) => p.path === r || p.path === normalizePath(r)) ??
    project.pages.find((p) => p.name.toLowerCase() === lower);
  if (!page) throw new SiteToolError(`Page "${ref}" introuvable. Pages : ${project.pages.map((p) => `${p.name} (${p.path})`).join(", ")}`);
  return page;
}

function summary(p: Page) {
  return { id: p.id, name: p.name, path: p.path, isHome: p.isHome, seo: { title: p.seo.title, description: p.seo.description }, elements: Object.keys(p.nodes).length, customCode: !!p.codeOverride };
}

/** Parse code into the page. Refuses (without changing anything) code the visual editor cannot keep editable. */
function writeCode(project: Project, page: Page, code: string): string {
  const outcome = syncCodeToPage(project, page, code);
  if (outcome.kind === "syntax-error") {
    throw new SiteToolError(`Erreur de syntaxe, page inchangée :\n${outcome.diagnostics.map((d) => `L${d.line}:${d.column} ${d.message}`).join("\n")}`);
  }
  if (outcome.kind === "preserved") {
    throw new SiteToolError(
      `Code valide mais hors du périmètre visuel, page inchangée. Corrige :\n${outcome.diagnostics.map((d) => `- ${d.message}`).join("\n")}`,
    );
  }
  const i = project.pages.findIndex((p) => p.id === page.id);
  project.pages[i] = outcome.page;
  const warnings = outcome.diagnostics.filter((d) => d.severity !== "error").map((d) => `- ${d.message}`);
  return `Page "${page.name}" mise à jour (${Object.keys(outcome.page.nodes).length} éléments).${warnings.length ? `\nAvertissements :\n${warnings.slice(0, 20).join("\n")}` : ""}`;
}

function applySeo(page: Page, input: { seoTitle?: string; seoDescription?: string }) {
  if (input.seoTitle !== undefined) page.seo.title = input.seoTitle;
  if (input.seoDescription !== undefined) page.seo.description = input.seoDescription;
}

export const SITE_TOOLS = [
  tool({
    name: "list_pages",
    description: "Liste les pages du site (id, nom, route, SEO, nombre d'éléments).",
    schema: z.object({}),
    mutates: false,
    run: (project) => JSON.stringify(project.pages.map(summary)),
  }),
  tool({
    name: "read_page",
    description: "Renvoie le code React + Tailwind actuel d'une page (exactement ce que l'export produit). Lis toujours une page avant de la réécrire.",
    schema: z.object({ page: zPageRef }),
    mutates: false,
    run: (project, { page }) => {
      const p = findPage(project, page);
      return JSON.stringify({ ...summary(p), code: p.codeOverride?.code ?? generatePageCode(project, p) });
    },
  }),
  tool({
    name: "write_page",
    description:
      "Remplace tout le contenu d'une page par ce code React + Tailwind. Le code doit respecter la syntaxe supportée (un export default function qui renvoie un seul <main>, JSX statique, className en chaîne littérale, icônes lucide-react uniquement). En cas d'erreur, la page n'est pas modifiée et l'erreur explique quoi corriger.",
    schema: z.object({ page: zPageRef, code: zCode.describe("Fichier complet de la page") }),
    mutates: true,
    run: (project, { page, code }) => writeCode(project, findPage(project, page), code),
  }),
  tool({
    name: "create_page",
    description: "Crée une nouvelle page (route déduite du nom si absente). Optionnellement avec son code complet et son SEO.",
    schema: z.object({
      name: z.string().min(1).max(80),
      path: z.string().max(200).optional().describe("Route, ex. /a-propos"),
      code: zCode.optional(),
      seoTitle: z.string().max(200).optional(),
      seoDescription: z.string().max(500).optional(),
    }),
    mutates: true,
    run: (project, input) => {
      const page = addPage(project, input.name, input.path);
      applySeo(page, input);
      let out = `Page "${page.name}" créée : route ${page.path}, id ${page.id}.`;
      if (input.code) {
        try {
          out += `\n${writeCode(project, page, input.code)}`;
        } catch (e) {
          out += `\nLa page est créée vide car le code a été refusé : ${(e as Error).message}`;
        }
      }
      return out;
    },
  }),
  tool({
    name: "update_page",
    description: "Renomme une page, change sa route ou son SEO (titre et description).",
    schema: z.object({
      page: zPageRef,
      name: z.string().min(1).max(80).optional(),
      path: z.string().max(200).optional(),
      seoTitle: z.string().max(200).optional(),
      seoDescription: z.string().max(500).optional(),
    }),
    mutates: true,
    run: (project, input) => {
      const page = findPage(project, input.page);
      if (input.name) renamePage(project, page.id, input.name);
      if (input.path) {
        if (!PATH_RE.test(normalizePath(input.path))) throw new SiteToolError("Route invalide");
        setPagePath(project, page.id, input.path);
      }
      applySeo(page, input);
      return JSON.stringify(summary(page));
    },
  }),
  tool({
    name: "delete_page",
    description: "Supprime une page (l'utilisateur peut annuler). Ne le fais que si on te le demande explicitement.",
    schema: z.object({ page: zPageRef }),
    mutates: true,
    run: (project, { page }) => {
      const p = findPage(project, page);
      removePage(project, p.id);
      return `Page "${p.name}" supprimée.`;
    },
  }),
  tool({
    name: "add_section",
    description: `Ajoute un bloc prêt à l'emploi à la fin d'une page (ou à une position). Blocs : ${TEMPLATES.filter((t) => t.category !== "basic").map((t) => `${t.id} (${t.label}${t.variant ? ` ${t.variant}` : ""})`).join(", ")}. Pratique pour démarrer, puis personnalise avec read_page / write_page.`,
    schema: z.object({
      page: zPageRef,
      block: z.string().max(40),
      position: z.number().int().min(0).max(500).optional().describe("Index parmi les sections de la page ; fin par défaut"),
    }),
    mutates: true,
    run: (project, { page, block, position }) => {
      const p = findPage(project, page);
      const t = getTemplate(block);
      if (!t) throw new SiteToolError(`Bloc "${block}" inconnu.`);
      if (p.codeOverride) throw new SiteToolError("Cette page a du code personnalisé : réécris-la avec write_page.");
      const root = p.nodes[p.rootId]!;
      insertFragment(p, p.rootId, Math.min(position ?? root.children.length, root.children.length), t.create());
      return `Bloc "${t.label}" ajouté à "${p.name}".`;
    },
  }),
  tool({
    name: "set_design_tokens",
    description: "Définit ou modifie des couleurs et polices de marque (utilisables ensuite comme bg-<nom>, text-<nom>, font-<nom>).",
    schema: z.object({
      colors: z.record(z.string().regex(TOKEN_NAME_RE), z.string().regex(/^#[0-9a-fA-F]{3,8}$/)).optional().describe("ex. { \"primary\": \"#2563eb\" }"),
      fonts: z.record(z.string().regex(TOKEN_NAME_RE), z.string().max(120).regex(/^[\w\s"',-]+$/)).optional().describe("ex. { \"display\": \"Poppins, sans-serif\" }"),
    }),
    mutates: true,
    run: (project, { colors, fonts }) => {
      Object.assign(project.tokens.colors, colors ?? {});
      Object.assign(project.tokens.fonts, fonts ?? {});
      return JSON.stringify(project.tokens);
    },
  }),
] as const;

export type SiteToolName = (typeof SITE_TOOLS)[number]["name"];

export function getSiteTool(name: string): SiteTool | undefined {
  return (SITE_TOOLS as readonly SiteTool[]).find((t) => t.name === name);
}

/** JSON Schema for a tool's input (object schema without the $schema key). */
export function siteToolJsonSchema(t: SiteTool): { type: "object"; properties?: Record<string, unknown>; required?: string[]; [k: string]: unknown } {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(t.schema) as Record<string, unknown>;
  void _ignored;
  return { ...schema, type: "object" };
}

/** Validate and run a tool. Never throws: errors become `{ ok: false }` results. */
export function runSiteTool(project: Project, name: string, input: unknown): { ok: boolean; text: string; mutated: boolean } {
  const t = getSiteTool(name);
  if (!t) return { ok: false, text: `Outil inconnu : ${name}`, mutated: false };
  const parsed = t.schema.safeParse(input ?? {});
  if (!parsed.success) {
    return { ok: false, text: `Paramètres invalides : ${parsed.error.issues.map((i) => `${i.path.join(".") || "(racine)"} ${i.message}`).join("; ")}`, mutated: false };
  }
  try {
    const text = t.run(project, parsed.data as never);
    // Edits to a linked component instance update the component and its other copies.
    if (t.mutates) reconcileComponents(project);
    return { ok: true, text, mutated: t.mutates };
  } catch (e) {
    if (e instanceof SiteToolError || e instanceof OperationError) return { ok: false, text: e.message, mutated: false };
    return { ok: false, text: `Erreur : ${e instanceof Error ? e.message : String(e)}`, mutated: false };
  }
}

/** Stable system prompt (cache-friendly: no per-request data). */
export const SITE_AGENT_SYSTEM_PROMPT = `Tu es l'assistant de StudioFlow, un constructeur visuel de sites web qui génère du vrai code React + Tailwind CSS v4.
Tu travailles directement sur le site de l'utilisateur avec tes outils. Tu réponds en français, brièvement, et tu décris ce que tu as changé.

Méthode :
- Lis une page (read_page) avant de la modifier, puis réécris-la en entier avec write_page.
- Pour une nouvelle page, utilise create_page avec son code complet et un SEO (titre ≤ 60 caractères, description ≤ 155).
- add_section ajoute des blocs prêts à l'emploi (navbar, hero, tarifs, FAQ, footer…) si l'utilisateur veut aller vite.
- Si un outil renvoie une erreur, corrige le code et réessaie.
- Si tu as l'outil view_page, utilise-le pour regarder le rendu réel d'une page : après une création ou une refonte, vérifie le résultat (desktop puis mobile si utile) et corrige ce qui ne va pas (débordements, contrastes, espacements, alignements). Ne l'appelle pas après chaque petite retouche.
- Si l'utilisateur joint une image (capture d'un site, maquette), reproduis fidèlement sa mise en page, sa hiérarchie, ses couleurs et ses espacements avec la syntaxe ci-dessous ; remplace les photos par des images d'exemple et les marques par des contenus neutres, sauf si c'est son propre site.
- Composants liés : certains éléments sont des copies d'un composant réutilisable (signalés dans le contexte). Modifier le style ou la structure d'une copie modifie toutes les copies ; leurs textes restent propres à chaque copie.
- Chaque modification est annulable par l'utilisateur (Ctrl+Z) : agis sans demander de confirmation, sauf pour supprimer une page.

Syntaxe obligatoire du code d'une page (sinon il est refusé) :
- import optionnel d'icônes nommées depuis "lucide-react" uniquement ;
- un seul \`export default function NomPage()\` dont le corps est uniquement \`return (<main className="…">…</main>);\` ;
- JSX statique : pas de {variables}, pas de .map(), pas de conditions, pas de onClick, pas de style={{}}, pas de fragments <>…</>, pas de composants personnalisés ;
- className toujours en chaîne littérale ;
- éléments : div section header footer nav main article aside ul ol li figure (conteneurs), h1-h6, p span blockquote small strong em figcaption (texte seul, pas de balises dedans), button, a (href, target), img (src, alt), video, hr, form, input, textarea, label, icônes <Star /> ;
- un commentaire {/* Nom */} juste avant un élément devient le nom du calque ;
- URLs : http(s)://, mailto:, tel:, #ancre ou chemins relatifs (/contact). Images d'exemple : https://images.unsplash.com/… ou https://placehold.co/….

Style :
- Desktop d'abord : classes sans préfixe = ordinateur ; surcharges avec max-lg: (tablette) et max-md: (mobile). N'utilise pas sm:/md:/lg:.
- Utilise les couleurs de marque du projet (bg-primary, text-primary…) quand elles existent.
- Animations d'apparition au scroll possibles : "animate-[sf-slide-up_600ms_ease-out_0ms_both] motion-reduce:animate-none [animation-timeline:view()] [animation-range:entry_0%_cover_30%]" (presets : fade-in, slide-up, slide-left, slide-right, scale-in, zoom-in, blur-in, pop…).
- Vise un rendu moderne et soigné : hiérarchie typographique claire, espacements généreux, contrastes accessibles, texte réaliste en français.`;
