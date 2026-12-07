import { newId } from "./ids";
import { SCHEMA_VERSION, type Breakpoint, type NodeType, type Page, type Project, type SFNode } from "./schema";

export const DEFAULT_BREAKPOINTS: Breakpoint[] = [
  { id: "tablet", label: "Tablette", below: 1024, previewWidth: 768 },
  { id: "mobile", label: "Mobile", below: 768, previewWidth: 375 },
];

export const DESKTOP_PREVIEW_WIDTH = 1280;

export function createNode(type: NodeType, init: Partial<Omit<SFNode, "type">> = {}): SFNode {
  return {
    id: init.id ?? newId(),
    type,
    ...(init.tag ? { tag: init.tag } : {}),
    ...(init.name ? { name: init.name } : {}),
    props: init.props ?? {},
    style: init.style ?? {},
    responsive: init.responsive ?? {},
    hover: init.hover ?? {},
    ...(init.animation ? { animation: init.animation } : {}),
    extraClasses: init.extraClasses ?? [],
    children: init.children ?? [],
    editor: init.editor ?? {},
  };
}

export function createPage(name: string, path: string, isHome = false): Page {
  const root = createNode("container", {
    tag: "main",
    name: "Page",
    style: { minHeight: "screen", backgroundColor: "white", color: "zinc-900", fontFamily: "sans" },
  });
  return {
    id: newId("pg_"),
    name,
    path,
    isHome,
    seo: { title: name, description: "" },
    rootId: root.id,
    nodes: { [root.id]: root },
  };
}

export function createProject(name: string): Project {
  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId("prj_"),
    name,
    createdAt: now,
    updatedAt: now,
    breakpoints: structuredClone(DEFAULT_BREAKPOINTS),
    tokens: {
      colors: { primary: "#2563eb", "primary-foreground": "#ffffff", surface: "#f8fafc" },
      fonts: {},
    },
    assets: [],
    components: [],
    animations: [],
    pages: [createPage("Home", "/", true)],
    settings: { lang: "fr" },
  };
}
