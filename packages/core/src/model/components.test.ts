import { describe, expect, it } from "vitest";
import { generatePageCode } from "../codegen/jsx";
import { syncCodeToPage } from "../parser/sync";
import { getTemplate } from "../templates/library";
import {
  addVariant, countInstances, createComponentFromNode, detachInstance, insertInstance, instanceRootOf, reconcileComponents,
  removeComponent, removeVariant, setInstanceVariant,
} from "./components";
import { createNode, createProject } from "./factory";
import { loadProject } from "./migrate";
import { cloneFragment, extractFragment, insertFragment, removeNode, setProp, setStyle } from "./operations";
import type { Page, Project } from "./schema";
import { checkTreeIntegrity, collectSubtree } from "./tree";

const base = { kind: "base" } as const;

/** A card (container > heading + text) turned into a component, plus a second copy. */
function setup() {
  const project = createProject("P");
  const page = project.pages[0]!;
  const card = createNode("container", { name: "Carte", style: { paddingTop: "4", backgroundColor: "white" } });
  const title = createNode("heading", { props: { text: "Titre A" }, style: { fontSize: "xl" } });
  const body = createNode("text", { props: { text: "Texte A" } });
  card.children = [title.id, body.id];
  const cardId = insertFragment(page, page.rootId, 0, { rootId: card.id, nodes: { [card.id]: card, [title.id]: title, [body.id]: body } });
  const componentId = createComponentFromNode(project, page, cardId, "Carte");
  const copyId = insertInstance(project, page, componentId, page.rootId, 1);
  return { project, page, componentId, a: cardId, b: copyId };
}

const childOf = (page: Page, id: string, i: number) => page.nodes[page.nodes[id]!.children[i]!]!;

function valid(project: Project) {
  for (const p of project.pages) expect(checkTreeIntegrity(p.nodes, p.rootId)).toEqual([]);
  expect(() => loadProject(JSON.parse(JSON.stringify(project)))).not.toThrow();
}

describe("linked components", () => {
  it("creates a component whose copies are in sync", () => {
    const { project, page, componentId, a, b } = setup();
    expect(page.nodes[a]!.instance).toEqual({ componentId });
    expect(page.nodes[b]!.instance).toEqual({ componentId });
    expect(childOf(page, b, 0).props.text).toBe("Titre A");
    expect(countInstances(project, componentId)).toBe(2);
    expect(reconcileComponents(project)).toBe(false);
    valid(project);
  });

  it("propagates style and structure edits but keeps per-copy content", () => {
    const { project, page, a, b } = setup();
    setProp(page, childOf(page, b, 0).id, "text", "Titre B");
    expect(reconcileComponents(project)).toBe(false); // content is per copy

    setStyle(page, childOf(page, a, 0).id, base, "fontSize", "3xl");
    expect(reconcileComponents(project, page.id)).toBe(true);
    expect(childOf(page, b, 0).style.fontSize).toBe("3xl");
    expect(childOf(page, b, 0).props.text).toBe("Titre B");
    expect(childOf(page, a, 0).props.text).toBe("Titre A");

    // A node added in one copy appears in the others.
    const btn = createNode("button", { props: { text: "Voir" } });
    insertFragment(page, b, 2, { rootId: btn.id, nodes: { [btn.id]: btn } });
    reconcileComponents(project, page.id);
    expect(page.nodes[a]!.children).toHaveLength(3);
    expect(childOf(page, a, 2).props.text).toBe("Voir");

    // And a removal too.
    removeNode(page, childOf(page, a, 1).id);
    reconcileComponents(project, page.id);
    expect(page.nodes[b]!.children).toHaveLength(2);
    expect(reconcileComponents(project)).toBe(false);
    valid(project);
  });

  it("propagates across pages and keeps ids of existing nodes", () => {
    const { project, page, componentId, a } = setup();
    const other = structuredClone(project.pages[0]!);
    other.id = "page2";
    other.path = "/autre";
    other.isHome = false;
    const otherCopy = insertInstance(project, other, componentId, other.rootId, 0);
    project.pages.push(other);
    const ids = collectSubtree(other.nodes, otherCopy);
    setStyle(page, a, base, "backgroundColor", "slate-100");
    reconcileComponents(project, page.id);
    expect(other.nodes[otherCopy]!.style.backgroundColor).toBe("slate-100");
    expect(collectSubtree(other.nodes, otherCopy)).toEqual(ids);
  });

  it("variants override styles of the copies that use them", () => {
    const { project, page, componentId, a, b } = setup();
    const v = addVariant(project, componentId, "Sombre");
    setInstanceVariant(project, page, b, v);
    setStyle(page, b, base, "backgroundColor", "slate-900");
    reconcileComponents(project, page.id);
    const component = project.components[0]!;
    expect(component.nodes[component.rootId]!.style.backgroundColor).toBe("white");
    expect(component.variants[0]!.styles[component.rootId]!.style).toEqual({ backgroundColor: "slate-900" });
    expect(page.nodes[a]!.style.backgroundColor).toBe("white");

    // A third copy switched to the variant gets its look.
    const c = insertInstance(project, page, componentId, page.rootId, 2, v);
    expect(page.nodes[c]!.style.backgroundColor).toBe("slate-900");

    // Base edits still reach variant copies (for keys the variant does not override).
    setStyle(page, a, base, "paddingTop", "8");
    reconcileComponents(project, page.id);
    expect(page.nodes[b]!.style).toMatchObject({ paddingTop: "8", backgroundColor: "slate-900" });

    removeVariant(project, componentId, v);
    expect(page.nodes[b]!.instance!.variantId).toBeUndefined();
    expect(page.nodes[b]!.style.backgroundColor).toBe("white");
    valid(project);
  });

  it("copy/paste of a copy stays linked; detaching makes it independent", () => {
    const { project, page, componentId, a, b } = setup();
    const pasted = insertFragment(page, page.rootId, 3, cloneFragment(extractFragment(page, a)));
    expect(countInstances(project, componentId)).toBe(3);
    expect(reconcileComponents(project)).toBe(false);

    detachInstance(page, b);
    expect(page.nodes[b]!.instance).toBeUndefined();
    setStyle(page, b, base, "backgroundColor", "red-500");
    reconcileComponents(project, page.id);
    expect(page.nodes[a]!.style.backgroundColor).toBe("white");
    expect(page.nodes[pasted]!.style.backgroundColor).toBe("white");

    removeComponent(project, componentId);
    expect(project.components).toHaveLength(0);
    expect(page.nodes[a]!.instance).toBeUndefined();
    expect(instanceRootOf(page.nodes, childOf(page, a, 0).id)).toBeUndefined();
    valid(project);
  });

  it("refuses nested copies and cleans links of moved nodes", () => {
    const { project, page, componentId, a } = setup();
    expect(() => insertInstance(project, page, componentId, a, 0)).toThrow();
    // A copy pasted inside another copy is flattened into it.
    insertFragment(page, a, 0, cloneFragment(extractFragment(page, a)));
    reconcileComponents(project, page.id);
    const inner = childOf(page, a, 0);
    expect(inner.instance).toBeUndefined();
    expect(project.components[0]!.nodes[project.components[0]!.rootId]!.children).toHaveLength(3);
    valid(project);
  });

  it("survives the code round-trip", () => {
    const { project, page, componentId, a, b } = setup();
    const code = generatePageCode(project, page);
    const out = syncCodeToPage(project, page, code.replace("Titre A", "Titre modifié"));
    expect(out.kind).toBe("applied");
    if (out.kind !== "applied") return;
    project.pages[0] = out.page;
    expect(out.page.nodes[a]!.instance).toEqual({ componentId });
    expect(reconcileComponents(project)).toBe(false);
    expect(generatePageCode(project, out.page)).toBe(code.replace("Titre A", "Titre modifié"));
    void b;
  });

  it("loads documents saved before variants existed", () => {
    const project = createProject("P");
    const json = JSON.parse(JSON.stringify(project));
    const frag = getTemplate("button")!.create();
    json.components.push({ id: "cmp_old", name: "Ancien", category: "x", rootId: frag.rootId, nodes: frag.nodes, createdAt: "2026-01-01" });
    expect(loadProject(json).components[0]!.variants).toEqual([]);
  });
});
