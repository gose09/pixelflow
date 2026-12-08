/**
 * StudioFlow MCP server.
 *
 * Exposes the projects stored by the studio to MCP clients such as Claude Code.
 * Security model:
 *  - read tools never write; edit tools (disabled with `readOnly`) only change
 *    project documents through the shared, validated site tools: code is parsed,
 *    never executed, and a version snapshot is taken before every change;
 *  - no filesystem access beyond the project repository: every lookup goes
 *    through `ProjectRepository`, whose paths derive only from validated ids;
 *  - every id argument is validated against `ID_RE` before use;
 *  - outputs are bounded (binary assets are listed, never inlined).
 */
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  ID_RE,
  SITE_TOOLS,
  TEXT_TYPES,
  loadProject,
  runSiteTool,
  exportProject,
  generatePageFiles,
  TARGETS,
  type CodeTarget,
  exportProjectJson,
  generatePageCode,
  nodeClasses,
  renderNode,
  type Page,
  type Project,
  type SFNode,
} from "@studioflow/core";
import type { ProjectRepository } from "@studioflow/storage";
import { z } from "zod";

export const SERVER_NAME = "studioflow";
export const SERVER_VERSION = "0.1.0";

const zId = z.string().regex(ID_RE, "invalid id");
const zTarget = z.enum(TARGETS.map((t) => t.id) as [CodeTarget, ...CodeTarget[]]);

type Content = { content: { type: "text"; text: string }[]; isError?: boolean };
const json = (value: unknown): Content => ({ content: [{ type: "text", text: JSON.stringify(value, null, 2) }] });
const text = (value: string): Content => ({ content: [{ type: "text", text: value }] });
const fail = (message: string): Content => ({ content: [{ type: "text", text: message }], isError: true });

class UserError extends Error {}

export interface ServerOptions {
  /** Hide the edit tools (STUDIOFLOW_MCP_READONLY=1). */
  readOnly?: boolean;
}

export function createServer(repo: ProjectRepository, options: ServerOptions = {}): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions:
        "Access to StudioFlow website projects (visual designs with generated React/Tailwind code). " +
        "Start with list_projects, then get_project_instructions for implementation guidance. " +
        "Use get_page for a page's generated code and get_component_tree / get_component_properties to inspect elements." +
        (options.readOnly
          ? ""
          : " To change the site, use write_page (full page code, validated by the StudioFlow parser), create_page, update_page, add_section, set_design_tokens or delete_page: the open editor reloads automatically and the user can undo."),
    },
  );

  async function project(id: string): Promise<Project> {
    const p = await repo.get(id);
    if (!p) throw new UserError(`Project "${id}" not found. Call list_projects to see available ids.`);
    return p;
  }
  function page(p: Project, pageId: string): Page {
    const pg = p.pages.find((x) => x.id === pageId || x.path === pageId);
    if (!pg) throw new UserError(`Page "${pageId}" not found in project "${p.id}". Call list_pages.`);
    return pg;
  }
  /** Wrap a handler so expected errors become tool errors rather than protocol errors. */
  const safe = <A,>(fn: (args: A) => Promise<Content>) => async (args: A): Promise<Content> => {
    try {
      return await fn(args);
    } catch (e) {
      if (e instanceof UserError) return fail(e.message);
      return fail(`Internal error: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const ro = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;

  server.registerTool("list_projects", {
    title: "List projects",
    description: "List all StudioFlow projects (id, name, page count, last update).",
    inputSchema: {},
    annotations: ro,
  }, safe(async () => json(await repo.list())));

  server.registerTool("get_project", {
    title: "Get project overview",
    description: "Project overview: settings, breakpoints, design tokens, pages and asset counts. Use get_page for page content.",
    inputSchema: { projectId: zId },
    annotations: ro,
  }, safe(async ({ projectId }: { projectId: string }) => {
    const p = await project(projectId);
    return json({
      id: p.id, name: p.name, schemaVersion: p.schemaVersion, createdAt: p.createdAt, updatedAt: p.updatedAt,
      settings: p.settings, breakpoints: p.breakpoints, tokens: p.tokens,
      pages: p.pages.map(pageSummary),
      animations: p.animations.map((a) => ({ name: a.name, label: a.label, css: `@keyframes sf-${a.name}`, steps: a.keyframes.length })),
      assets: p.assets.length, customComponents: p.components.map((c) => ({ id: c.id, name: c.name })),
    });
  }));

  server.registerTool("list_pages", {
    title: "List pages",
    description: "List the pages of a project with their routes and SEO metadata.",
    inputSchema: { projectId: zId },
    annotations: ro,
  }, safe(async ({ projectId }: { projectId: string }) => json((await project(projectId)).pages.map(pageSummary))));

  server.registerTool("get_page", {
    title: "Get page",
    description: "A page's metadata and its generated code (exactly what the export produces). `pageId` may be the page id or its route (e.g. \"/\"). `target` picks the language (default react-tailwind, the editable source format); other targets also return their stylesheets in `files`.",
    inputSchema: { projectId: zId, pageId: z.string().max(200), target: zTarget.optional() },
    annotations: ro,
  }, safe(async ({ projectId, pageId, target }: { projectId: string; pageId: string; target?: CodeTarget }) => {
    const p = await project(projectId);
    const pg = page(p, pageId);
    return json({
      ...pageSummary(pg),
      customCode: pg.codeOverride ? { reason: pg.codeOverride.reason } : undefined,
      code: generatePageCode(p, pg),
      ...(target && target !== "react-tailwind" ? { target, files: generatePageFiles(p, pg, target) } : {}),
    });
  }));

  server.registerTool("get_component_tree", {
    title: "Get component tree",
    description: "The element tree of a page (ids, types, names, tags, Tailwind classes, text). Use get_component_properties for one element's full details.",
    inputSchema: { projectId: zId, pageId: z.string().max(200), maxDepth: z.number().int().min(1).max(64).optional() },
    annotations: ro,
  }, safe(async ({ projectId, pageId, maxDepth }: { projectId: string; pageId: string; maxDepth?: number }) => {
    const p = await project(projectId);
    const pg = page(p, pageId);
    const walk = (id: string, depth: number): unknown => {
      const n = pg.nodes[id];
      if (!n) return null;
      const out: Record<string, unknown> = { id: n.id, type: n.type };
      if (n.name) out.name = n.name;
      if (n.tag) out.tag = n.tag;
      const cls = nodeClasses(n, p.breakpoints);
      if (cls.length) out.className = cls.join(" ");
      if (n.props.text !== undefined) out.text = truncate(n.props.text, 160);
      if (n.editor.hidden) out.hidden = true;
      if (n.children.length) {
        out.children = depth >= (maxDepth ?? 64) ? `${n.children.length} children (maxDepth reached)` : n.children.map((c) => walk(c, depth + 1));
      }
      return out;
    };
    return json(walk(pg.rootId, 1));
  }));

  server.registerTool("get_component_properties", {
    title: "Get component properties",
    description: "Full properties of one element: props, base/hover/responsive styles, animation, generated classes and its JSX.",
    inputSchema: { projectId: zId, pageId: z.string().max(200), nodeId: zId },
    annotations: ro,
  }, safe(async ({ projectId, pageId, nodeId }: { projectId: string; pageId: string; nodeId: string }) => {
    const p = await project(projectId);
    const pg = page(p, pageId);
    const n: SFNode | undefined = pg.nodes[nodeId];
    if (!n) throw new UserError(`Element "${nodeId}" not found on page "${pg.name}". Call get_component_tree.`);
    const responsive = Object.fromEntries(
      Object.entries(n.responsive).map(([bpId, style]) => {
        const bp = p.breakpoints.find((b) => b.id === bpId);
        return [bp ? `${bp.label} (<${bp.below}px)` : bpId, style];
      }),
    );
    return json({
      id: n.id, type: n.type, tag: n.tag, name: n.name, props: n.props,
      style: n.style, hover: n.hover, responsive, animation: n.animation, extraClasses: n.extraClasses,
      isTextElement: TEXT_TYPES.has(n.type), childIds: n.children,
      className: nodeClasses(n, p.breakpoints).join(" "),
      jsx: renderNode(pg.nodes, n.id, 0, { breakpoints: p.breakpoints }),
    });
  }));

  server.registerTool("get_design_tokens", {
    title: "Get design tokens",
    description: "Project design tokens (brand colors and fonts) and how they map to Tailwind utilities.",
    inputSchema: { projectId: zId },
    annotations: ro,
  }, safe(async ({ projectId }: { projectId: string }) => {
    const p = await project(projectId);
    return json({
      colors: p.tokens.colors,
      fonts: p.tokens.fonts,
      usage: {
        colors: Object.keys(p.tokens.colors).map((k) => `bg-${k} / text-${k} / border-${k} (CSS var --color-${k})`),
        fonts: Object.keys(p.tokens.fonts).map((k) => `font-${k} (CSS var --font-${k})`),
        note: "Tokens are declared in app/globals.css with Tailwind v4 @theme in the exported project.",
      },
    });
  }));

  server.registerTool("get_assets", {
    title: "Get assets",
    description: "Assets of a project (images, SVG, fonts) with folder, size and the URL they have in the exported project.",
    inputSchema: { projectId: zId },
    annotations: ro,
  }, safe(async ({ projectId }: { projectId: string }) => {
    const p = await project(projectId);
    return json(p.assets.map((a) => ({ ...a, exportedUrl: `/assets/${a.fileName}` })));
  }));

  server.registerTool("get_responsive_settings", {
    title: "Get responsive settings",
    description: "Breakpoints and the desktop-first responsive convention (max-* Tailwind variants).",
    inputSchema: { projectId: zId },
    annotations: ro,
  }, safe(async ({ projectId }: { projectId: string }) => {
    const p = await project(projectId);
    return json({
      strategy: "desktop-first",
      base: "Unprefixed classes are the desktop design.",
      breakpoints: p.breakpoints.map((b) => ({
        ...b,
        tailwindVariant: b.below === 1024 ? "max-lg:" : b.below === 768 ? "max-md:" : `max-[${b.below}px]:`,
        appliesWhen: `viewport width < ${b.below}px`,
      })),
    });
  }));

  server.registerTool("export_project", {
    title: "Export project",
    description:
      "Export a project. format \"json\": the versioned StudioFlow document. format \"nextjs\" (alias of \"code\" with target react-tailwind) or \"code\": the text files of a runnable project in `target` (react-tailwind, react-css, html-tailwind, html-css, vue, svelte, astro; binary assets are listed, not inlined). Nothing is written to disk.",
    inputSchema: { projectId: zId, format: z.enum(["json", "nextjs", "code"]).default("nextjs"), target: zTarget.optional() },
    annotations: ro,
  }, safe(async ({ projectId, format, target }: { projectId: string; format?: "json" | "nextjs" | "code"; target?: CodeTarget }) => {
    const p = await project(projectId);
    if (format === "json") return json(exportProjectJson(p));
    const { files, warnings } = await exportProject(p, format === "code" ? target ?? "react-tailwind" : "react-tailwind", { readAsset: (f) => repo.readAsset(p.id, f) });
    const textFiles: Record<string, string> = {};
    const binaryFiles: { path: string; bytes: number }[] = [];
    for (const [path, content] of Object.entries(files)) {
      if (typeof content === "string") textFiles[path] = content;
      else binaryFiles.push({ path, bytes: content.byteLength });
    }
    return json({ warnings, files: textFiles, binaryFiles });
  }));

  server.registerTool("get_project_instructions", {
    title: "Get project instructions",
    description: "Implementation guide for an AI agent working on this project: stack, conventions, pages, tokens and how to use the other tools.",
    inputSchema: { projectId: zId },
    annotations: ro,
  }, safe(async ({ projectId }: { projectId: string }) => text(projectInstructions(await project(projectId)))));

  // ---- Edit tools (shared with the in-app assistant) ---------------------------
  if (!options.readOnly) {
    for (const t of SITE_TOOLS) {
      if (!t.mutates) continue;
      server.registerTool(t.name, {
        title: t.name.replace(/_/g, " "),
        description: `${t.description} (projet désigné par projectId)`,
        inputSchema: { projectId: zId, ...t.schema.shape },
        annotations: { readOnlyHint: false, destructiveHint: t.name === "delete_page" || t.name === "write_page", openWorldHint: false },
      }, safe(async (args: Record<string, unknown>) => {
        const { projectId, ...input } = args as { projectId: string } & Record<string, unknown>;
        const current = await project(projectId);
        const draft = structuredClone(current);
        const r = runSiteTool(draft, t.name, input);
        if (!r.ok) return fail(r.text);
        const next = loadProject(draft);
        await repo.createVersion(current.id, `Avant ${t.name} (Claude Code)`);
        await repo.save(next, { expectedUpdatedAt: current.updatedAt });
        return text(r.text);
      }));
    }
  }

  // ---- Resources --------------------------------------------------------------
  server.registerResource(
    "projects",
    "studioflow://projects",
    { title: "StudioFlow projects", description: "All projects", mimeType: "application/json" },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(await repo.list(), null, 2) }] }),
  );

  const projectList = async () => ({
    resources: (await repo.list()).map((s) => ({ uri: `studioflow://project/${s.id}`, name: s.name, mimeType: "application/json" })),
  });

  server.registerResource(
    "project",
    new ResourceTemplate("studioflow://project/{projectId}", { list: projectList }),
    { title: "Project document", description: "Versioned JSON export of a project", mimeType: "application/json" },
    async (uri, vars) => {
      const id = String(vars.projectId);
      if (!ID_RE.test(id)) throw new Error("invalid project id");
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(exportProjectJson(await project(id)), null, 2) }] };
    },
  );

  server.registerResource(
    "page-code",
    new ResourceTemplate("studioflow://project/{projectId}/page/{pageId}", {
      list: async () => {
        const resources = [];
        for (const s of await repo.list()) {
          const p = await repo.get(s.id);
          for (const pg of p?.pages ?? []) {
            resources.push({ uri: `studioflow://project/${s.id}/page/${pg.id}`, name: `${s.name} — ${pg.name} (${pg.path})`, mimeType: "text/tsx" });
          }
        }
        return { resources };
      },
    }),
    { title: "Page code", description: "Generated React + Tailwind code of a page", mimeType: "text/tsx" },
    async (uri, vars) => {
      const id = String(vars.projectId);
      const pageId = String(vars.pageId);
      if (!ID_RE.test(id) || !ID_RE.test(pageId)) throw new Error("invalid id");
      const p = await project(id);
      return { contents: [{ uri: uri.href, mimeType: "text/tsx", text: generatePageCode(p, page(p, pageId)) }] };
    },
  );

  server.registerResource(
    "instructions",
    new ResourceTemplate("studioflow://project/{projectId}/instructions", { list: undefined }),
    { title: "Project instructions", description: "Implementation guide for AI agents", mimeType: "text/markdown" },
    async (uri, vars) => {
      const id = String(vars.projectId);
      if (!ID_RE.test(id)) throw new Error("invalid project id");
      return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: projectInstructions(await project(id)) }] };
    },
  );

  return server;
}

function pageSummary(pg: Page) {
  return {
    id: pg.id, name: pg.name, path: pg.path, isHome: pg.isHome,
    seo: pg.seo, elementCount: Object.keys(pg.nodes).length, hasCustomCode: !!pg.codeOverride,
  };
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

export function projectInstructions(p: Project): string {
  const bps = p.breakpoints.map((b) => `- ${b.label}: < ${b.below}px → \`${b.below === 1024 ? "max-lg:" : b.below === 768 ? "max-md:" : `max-[${b.below}px]:`}\``).join("\n");
  const pages = p.pages.map((pg) => `- \`${pg.path}\` — ${pg.name}${pg.isHome ? " (home)" : ""} — id \`${pg.id}\`${pg.codeOverride ? " — custom code" : ""}`).join("\n");
  const colors = Object.entries(p.tokens.colors).map(([k, v]) => `- \`${k}\`: ${v}`).join("\n") || "- (none)";
  const fonts = Object.entries(p.tokens.fonts).map(([k, v]) => `- \`${k}\`: ${v}`).join("\n") || "- (none)";
  return `# ${p.name} — implementation guide

This project was designed in StudioFlow. The design is the source of truth; the code is generated from it.

## Stack of the exported project
- Next.js (App Router) + TypeScript (strict) + React
- Tailwind CSS v4: tokens live in \`app/globals.css\` (\`@theme\`), there is no tailwind.config
- Icons: lucide-react
- Language: \`${p.settings.lang}\`

## Responsive (desktop-first)
Unprefixed classes describe the desktop design. Smaller screens override them:
${bps}
Do not convert to mobile-first \`sm:/md:/lg:\` classes: the StudioFlow parser keeps those as raw classes.

## Pages
${pages}

## Design tokens
Colors (use \`bg-<name>\`, \`text-<name>\`, \`border-<name>\`):
${colors}

Fonts (use \`font-<name>\`):
${fonts}

## Animations
Entrance animations use \`animate-[sf-<preset>_<duration>_<easing>_<delay>_both]\` with \`motion-reduce:animate-none\`;
scroll-triggered ones add \`[animation-timeline:view()]\`. Keyframes are in \`app/globals.css\`.

## Code that StudioFlow can re-import visually
If code is pasted back into the studio, keep it within the supported syntax (docs/SUPPORTED_SYNTAX.md):
one default-exported function returning a single \`<main>\`, static JSX, string \`className\`s, no event handlers,
no expressions, no custom components. Anything else is preserved but pauses visual editing of that page.

## Useful tools
- \`get_page\` — generated code of a page
- \`get_component_tree\` / \`get_component_properties\` — inspect elements
- \`export_project\` — full Next.js project files or the JSON document
`;
}
