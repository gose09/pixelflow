import { describe, expect, it } from "vitest";
import { addVariant, createComponentFromNode, insertInstance, reconcileComponents } from "./components";
import { createNode, createProject } from "./factory";
import { applyLibraryImport, componentAssetFiles, componentDependencies, componentHash, outdatedLibraryComponents, renameComponentAssets } from "./libraries";
import { loadProject } from "./migrate";
import { deepClone, insertFragment, setProp, setStyle } from "./operations";
import type { Project } from "./schema";

function library() {
  const lib = createProject("Design system");
  lib.settings.library = true;
  lib.tokens.colors.brand = "#ff0055";
  const page = lib.pages[0]!;
  const card = createNode("container", { name: "Carte", style: { backgroundColor: "brand" } });
  const img = createNode("image", { props: { src: "/assets/logo.png", alt: "" } });
  const title = createNode("heading", { props: { text: "Titre" } });
  card.children = [img.id, title.id];
  const id = insertFragment(page, page.rootId, 0, { rootId: card.id, nodes: { [card.id]: card, [img.id]: img, [title.id]: title } });
  const componentId = createComponentFromNode(lib, page, id, "Carte");
  const variantId = addVariant(lib, componentId, "Sombre");
  return { lib, componentId, variantId };
}

const sent = (lib: Project, id: string) => {
  const c = deepClone(lib.components.find((x) => x.id === id)!);
  return { ...c, source: { projectId: lib.id, componentId: id, hash: componentHash(c) } };
};

describe("libraries", () => {
  it("imports, uses and updates a library component", () => {
    const { lib, componentId, variantId } = library();
    expect(componentAssetFiles(lib.components[0]!)).toEqual(["logo.png"]);
    const deps = componentDependencies(lib, lib.components[0]!);
    expect(deps.tokens.colors).toEqual({ brand: "#ff0055" });

    const site = createProject("Site");
    const imported = sent(lib, componentId);
    renameComponentAssets(imported, new Map([["logo.png", "logo-ab12.png"]]));
    const ids = applyLibraryImport(site, { libraryId: lib.id, components: [imported], ...deps });
    const localId = ids.get(componentId)!;
    expect(site.tokens.colors.brand).toBe("#ff0055");
    const page = site.pages[0]!;
    const a = insertInstance(site, page, localId, page.rootId, 0);
    const b = insertInstance(site, page, localId, page.rootId, 1, variantId);
    setProp(page, page.nodes[b]!.children[1]!, "text", "Mon titre");
    reconcileComponents(site, page.id);
    expect(page.nodes[page.nodes[a]!.children[0]!]!.props.src).toBe("/assets/logo-ab12.png");
    expect(outdatedLibraryComponents(site, new Map([[`${lib.id}:${componentId}`, componentHash(lib.components[0]!)]]))).toEqual([]);

    // The library changes: the site sees an update, applies it, copies keep their texts.
    const libPage = lib.pages[0]!;
    const libRoot = Object.keys(libPage.nodes).find((id) => libPage.nodes[id]!.instance)!;
    setStyle(libPage, libRoot, { kind: "base" }, "paddingTop", "8");
    reconcileComponents(lib, libPage.id);
    const newHash = componentHash(lib.components[0]!);
    const outdated = outdatedLibraryComponents(site, new Map([[`${lib.id}:${componentId}`, newHash]]));
    expect(outdated.map((c) => c.id)).toEqual([localId]);

    applyLibraryImport(site, { libraryId: lib.id, components: [sent(lib, componentId)], tokens: { colors: { brand: "#000000" }, fonts: {} }, animations: [] });
    expect(site.components).toHaveLength(1);
    expect(site.tokens.colors.brand).toBe("#ff0055"); // never overwritten
    expect(reconcileComponents(site, page.id)).toBe(false); // nothing pushed back
    expect(page.nodes[a]!.style.paddingTop).toBe("8");
    expect(page.nodes[b]!.style.paddingTop).toBe("8");
    expect(page.nodes[b]!.instance!.variantId).toBe(variantId);
    expect(page.nodes[page.nodes[b]!.children[1]!]!.props.text).toBe("Mon titre");
    expect(() => loadProject(JSON.parse(JSON.stringify(site)))).not.toThrow();
  });
});
