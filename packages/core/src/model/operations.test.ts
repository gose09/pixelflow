import { describe, expect, it } from "vitest";
import { createProject } from "./factory";
import { loadProject } from "./migrate";
import {
  addPage, duplicateNode, duplicatePage, insertFragment, moveNode, removeNode, removePage, setHomePage, setPagePath, setStyle,
} from "./operations";
import { checkTreeIntegrity } from "./tree";
import { getTemplate } from "../templates/library";

describe("node operations", () => {
  it("inserts, moves, duplicates and removes while keeping the tree valid", () => {
    const project = createProject("P");
    const page = project.pages[0]!;
    const section = insertFragment(page, page.rootId, 0, getTemplate("section")!.create());
    const heading = insertFragment(page, page.rootId, 1, getTemplate("heading")!.create());
    moveNode(page, heading, section, 0);
    expect(page.nodes[section]!.children).toEqual([heading]);
    const copy = duplicateNode(page, section);
    expect(page.nodes[page.rootId]!.children).toEqual([section, copy]);
    expect(page.nodes[copy]!.children[0]).not.toBe(heading);
    removeNode(page, section);
    expect(page.nodes[heading]).toBeUndefined();
    expect(checkTreeIntegrity(page.nodes, page.rootId)).toEqual([]);
  });

  it("refuses invalid moves", () => {
    const project = createProject("P");
    const page = project.pages[0]!;
    const section = insertFragment(page, page.rootId, 0, getTemplate("section")!.create());
    const inner = insertFragment(page, section, 0, getTemplate("container")!.create());
    expect(() => moveNode(page, section, inner, 0)).toThrow();
    const text = insertFragment(page, section, 0, getTemplate("paragraph")!.create());
    expect(() => moveNode(page, inner, text, 0)).toThrow();
    expect(() => removeNode(page, page.rootId)).toThrow();
  });

  it("sets and clears responsive styles", () => {
    const project = createProject("P");
    const page = project.pages[0]!;
    const id = insertFragment(page, page.rootId, 0, getTemplate("grid")!.create());
    setStyle(page, id, { kind: "breakpoint", id: "mobile" }, "gap", "8px");
    expect(page.nodes[id]!.responsive.mobile).toEqual({ gridTemplateColumns: "1", gap: "8px" });
    setStyle(page, id, { kind: "breakpoint", id: "mobile" }, "gap", undefined);
    setStyle(page, id, { kind: "breakpoint", id: "mobile" }, "gridTemplateColumns", undefined);
    expect(page.nodes[id]!.responsive.mobile).toBeUndefined();
  });
});

describe("page operations", () => {
  it("manages routes and the home page", () => {
    const project = createProject("P");
    const about = addPage(project, "À propos");
    expect(about.path).toBe("/a-propos");
    const again = addPage(project, "À propos");
    expect(again.path).toBe("/a-propos-2");
    setPagePath(project, again.id, "/team/members");
    expect(again.path).toBe("/team/members");
    expect(() => setPagePath(project, again.id, "/a-propos")).toThrow();
    setHomePage(project, about.id);
    expect(about.path).toBe("/");
    expect(project.pages.filter((p) => p.isHome)).toHaveLength(1);
    expect(project.pages[0]!.path).toBe("/home");
    const dup = duplicatePage(project, about.id);
    expect(dup.isHome).toBe(false);
    expect(dup.rootId).not.toBe(about.rootId);
    removePage(project, about.id);
    expect(project.pages.filter((p) => p.isHome)).toHaveLength(1);
    expect(() => loadProject(JSON.parse(JSON.stringify(project)))).not.toThrow();
  });

  it("rejects corrupted documents", () => {
    const project = createProject("P");
    const bad = JSON.parse(JSON.stringify(project));
    bad.pages[0].nodes[bad.pages[0].rootId].children.push("ghost");
    expect(() => loadProject(bad)).toThrow(/Structure de projet invalide/);
    expect(() => loadProject({ ...project, schemaVersion: 99 })).toThrow(/plus récente/);
  });
});

describe("HTML ids", () => {
  it("a block inserted twice gets unique ids and its click target follows", () => {
    const page = createProject("x").pages[0]!;
    insertFragment(page, page.rootId, 0, getTemplate("navbar")!.create());
    insertFragment(page, page.rootId, 1, getTemplate("navbar")!.create());
    const ids = Object.values(page.nodes).map((n) => n.props.elementId).filter(Boolean);
    expect(ids.sort()).toEqual(["menu-mobile", "menu-mobile-2"]);
    const targets = Object.values(page.nodes).map((n) => n.props.clickTarget).filter(Boolean);
    expect(targets.sort()).toEqual(["menu-mobile", "menu-mobile-2"]);
  });
});
