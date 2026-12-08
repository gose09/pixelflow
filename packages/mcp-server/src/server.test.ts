import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { addPage, createProject, getTemplate, insertFragment } from "@studioflow/core";
import { FileProjectRepository } from "@studioflow/storage";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "./server";

let dir: string;
let client: Client;
let projectId: string;
let homeId: string;

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r = (await client.callTool({ name, arguments: args })) as { content: { text: string }[]; isError?: boolean };
  return { text: r.content[0]!.text, isError: !!r.isError };
};
const callJson = async (name: string, args: Record<string, unknown> = {}) => JSON.parse((await call(name, args)).text);

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "sf-mcp-"));
  const repo = new FileProjectRepository(dir);
  const project = createProject("Agence Nova");
  const home = project.pages[0]!;
  insertFragment(home, home.rootId, 0, getTemplate("hero-centered")!.create());
  addPage(project, "Contact");
  await repo.create(project);
  projectId = project.id;
  homeId = home.id;

  const server = createServer(repo);
  const [a, b] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
});
afterAll(async () => {
  await client.close();
  await rm(dir, { recursive: true, force: true });
});

describe("StudioFlow MCP server", () => {
  const READ_TOOLS = [
    "export_project", "get_assets", "get_component_properties", "get_component_tree", "get_design_tokens",
    "get_page", "get_project", "get_project_instructions", "get_responsive_settings", "list_pages", "list_projects",
  ];
  const EDIT_TOOLS = ["add_section", "create_page", "delete_page", "set_design_tokens", "update_page", "write_page"];

  it("lists read tools and edit tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...READ_TOOLS, ...EDIT_TOOLS].sort());
    expect(tools.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name).sort()).toEqual(READ_TOOLS);
  });

  it("hides edit tools in read-only mode", async () => {
    const ro = createServer(new FileProjectRepository(dir), { readOnly: true });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const c = new Client({ name: "ro", version: "0" });
    await Promise.all([ro.connect(a), c.connect(b)]);
    const { tools } = await c.listTools();
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
    await c.close();
  });

  it("edits a project through the parser and keeps a version", async () => {
    const code = `export default function Tarifs() {\n  return (\n    <main className="p-8">\n      <h1 className="text-4xl font-bold">Nos tarifs</h1>\n    </main>\n  );\n}`;
    const created = await call("create_page", { projectId, name: "Tarifs", code, seoTitle: "Tarifs" });
    expect(created.isError).toBe(false);
    const pg = await callJson("get_page", { projectId, pageId: "/tarifs" });
    expect(pg.code).toContain("Nos tarifs");
    expect(pg.seo.title).toBe("Tarifs");
    const bad = await call("write_page", { projectId, page: "/tarifs", code: code.replace("<h1", "<h1 onClick={x}") });
    expect(bad.isError).toBe(true);
    expect((await callJson("get_page", { projectId, pageId: "/tarifs" })).code).toContain("Nos tarifs");
    const versions = await new FileProjectRepository(dir).listVersions(projectId);
    expect(versions.some((v) => v.label.includes("create_page"))).toBe(true);
    expect((await call("delete_page", { projectId, page: "/tarifs" })).isError).toBe(false);
  });

  it("lists projects and pages", async () => {
    const projects = await callJson("list_projects");
    expect(projects).toHaveLength(1);
    expect(projects[0].name).toBe("Agence Nova");
    const pages = await callJson("list_pages", { projectId });
    expect(pages.map((p: { path: string }) => p.path)).toEqual(["/", "/contact"]);
  });

  it("returns page code, tree and properties", async () => {
    const pg = await callJson("get_page", { projectId, pageId: "/" });
    expect(pg.code).toContain("export default function");
    expect(pg.code).toContain("<h1");
    const tree = await callJson("get_component_tree", { projectId, pageId: homeId });
    expect(tree.type).toBe("container");
    const find = (n: { type: string; children?: unknown }): { id: string } | undefined =>
      n.type === "heading" ? (n as unknown as { id: string }) : Array.isArray(n.children) ? n.children.map(find).find(Boolean) : undefined;
    const h = find(tree)!;
    const props = await callJson("get_component_properties", { projectId, pageId: homeId, nodeId: h.id });
    expect(props.jsx).toMatch(/^<h1 className="/);
    expect(props.className).toContain("font-");
  });

  it("returns tokens, responsive settings, assets and instructions", async () => {
    expect((await callJson("get_design_tokens", { projectId })).colors.primary).toBe("#2563eb");
    const rs = await callJson("get_responsive_settings", { projectId });
    expect(rs.breakpoints.map((b: { tailwindVariant: string }) => b.tailwindVariant)).toEqual(["max-lg:", "max-md:"]);
    expect(await callJson("get_assets", { projectId })).toEqual([]);
    expect((await call("get_project_instructions", { projectId })).text).toContain("desktop-first");
  });

  it("exports JSON and Next.js files without touching disk", async () => {
    const j = await callJson("export_project", { projectId, format: "json" });
    expect(j.format).toBe("studioflow.project");
    const n = await callJson("export_project", { projectId, format: "nextjs" });
    expect(Object.keys(n.files)).toContain("app/contact/page.tsx");
    expect(Object.keys(n.files)).toContain("package.json");
  });

  it("rejects invalid ids and reports unknown ones as tool errors", async () => {
    const bad = await call("get_project", { projectId: "../../etc/passwd" });
    expect(bad.isError).toBe(true);
    const missing = await call("get_project", { projectId: "nope" });
    expect(missing.isError).toBe(true);
    expect(missing.text).toContain("not found");
  });

  it("serves resources", async () => {
    const { resources } = await client.listResources();
    expect(resources.map((r) => r.uri)).toContain(`studioflow://project/${projectId}`);
    const r = await client.readResource({ uri: `studioflow://project/${projectId}/page/${homeId}` });
    expect((r.contents[0] as { text: string }).text).toContain("export default function");
  });
});
