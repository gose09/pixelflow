import ts from "typescript";
import { describe, expect, it } from "vitest";
import { addVariant, createComponentFromNode, insertInstance, reconcileComponents, setInstanceVariant } from "../model/components";
import { createNode, createProject } from "../model/factory";
import { insertFragment, setProp, setStyle } from "../model/operations";
import { exportNextProject } from "./next-project";

function syntaxErrors(code: string): string[] {
  const out = ts.transpileModule(code, {
    reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
    fileName: "x.tsx",
  });
  return (out.diagnostics ?? []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

describe("linked components export", () => {
  it("writes real React components with props and variants", async () => {
    const project = createProject("P");
    const page = project.pages[0]!;
    const card = createNode("container", { name: "Carte prix", style: { paddingTop: "4", backgroundColor: "white" } });
    const title = createNode("heading", { name: "Titre", props: { text: "Basique" }, style: { fontSize: "xl" } });
    const cta = createNode("link", { name: "Bouton", props: { text: "Choisir", href: "/prix" } });
    card.children = [title.id, cta.id];
    const cardId = insertFragment(page, page.rootId, 0, { rootId: card.id, nodes: { [card.id]: card, [title.id]: title, [cta.id]: cta } });
    const componentId = createComponentFromNode(project, page, cardId, "Carte prix");
    const variantId = addVariant(project, componentId, "Sombre");
    const copy = insertInstance(project, page, componentId, page.rootId, 1);
    setInstanceVariant(project, page, copy, variantId);
    setStyle(page, copy, { kind: "base" }, "backgroundColor", "black");
    reconcileComponents(project, page.id);
    const copyTitle = page.nodes[page.nodes[copy]!.children[0]!]!;
    const copyLink = page.nodes[page.nodes[copy]!.children[1]!]!;
    setProp(page, copyTitle.id, "text", "Pro « illimité »");
    setProp(page, copyLink.id, "href", "javascript:alert(1)");

    const { files } = await exportNextProject(project, { readAsset: async () => null });
    const comp = files["components/CartePrix.tsx"] as string;
    expect(comp).toContain("export interface CartePrixProps {");
    expect(comp).toContain(`variant?: "default" | "sombre";`);
    expect(comp).toContain(`titre = "Basique"`);
    expect(comp).toContain(`boutonHref = "/prix"`);
    expect(comp).toMatch(/className=\{\{ "default": "[^"]*bg-white[^"]*", "sombre": "[^"]*bg-black[^"]*" \}\[variant\]\}/);
    expect(comp).toContain(">{titre}</h2>");
    expect(comp).toContain("href={boutonHref}");
    expect(syntaxErrors(comp)).toEqual([]);

    const home = files["app/page.tsx"] as string;
    expect(home).toContain(`import CartePrix from "@/components/CartePrix";`);
    expect(home).toContain("<CartePrix />");
    expect(home).toContain(`<CartePrix titre="Pro « illimité »" boutonHref="#" variant="sombre" />`);
    expect(home).not.toContain("Basique");
    expect(syntaxErrors(home)).toEqual([]);
  });
});
