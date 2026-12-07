import { describe, expect, it } from "vitest";
import { generatePageCode } from "../codegen/jsx";
import { createProject } from "../model/factory";
import { insertFragment } from "../model/operations";
import { checkTreeIntegrity } from "../model/tree";
import { TEMPLATES } from "../templates/library";
import { syncCodeToPage } from "./sync";

function projectWith(templateIds: string[]) {
  const project = createProject("Test");
  const page = project.pages[0]!;
  for (const id of templateIds) insertFragment(page, page.rootId, 999, TEMPLATES.find((t) => t.id === id)!.create());
  return { project, page };
}

describe("design -> code -> design", () => {
  it.each(TEMPLATES.map((t) => t.id))("round-trips template %s without loss", (id) => {
    const { project, page } = projectWith([id]);
    const code = generatePageCode(project, page);
    const outcome = syncCodeToPage(project, page, code);
    expect(outcome.kind, JSON.stringify(outcome.diagnostics)).toBe("applied");
    if (outcome.kind !== "applied") return;
    expect(outcome.diagnostics.filter((d) => d.severity !== "info")).toEqual([]);
    expect(checkTreeIntegrity(outcome.page.nodes, outcome.page.rootId)).toEqual([]);
    // Stable: regenerated code is byte-identical, and ids are preserved.
    expect(generatePageCode(project, outcome.page)).toBe(code);
    expect(Object.keys(outcome.page.nodes).sort()).toEqual(Object.keys(page.nodes).sort());
  });

  it("applies a manual class edit to the model", () => {
    const { project, page } = projectWith(["button"]);
    const code = generatePageCode(project, page).replace("rounded-lg", "rounded-full").replace("Découvrir nos services", "Nous contacter");
    const outcome = syncCodeToPage(project, page, code);
    expect(outcome.kind).toBe("applied");
    if (outcome.kind !== "applied") return;
    const button = Object.values(outcome.page.nodes).find((n) => n.type === "button")!;
    expect(button.style.borderRadius).toBe("full");
    expect(button.props.text).toBe("Nous contacter");
  });

  it("keeps ids when an element is inserted before existing ones", () => {
    const { project, page } = projectWith(["heading", "paragraph"]);
    const before = Object.values(page.nodes).find((n) => n.type === "text")!;
    const code = generatePageCode(project, page).replace("<h2", `<hr className="my-4" />\n      <h2`);
    const outcome = syncCodeToPage(project, page, code);
    expect(outcome.kind).toBe("applied");
    if (outcome.kind !== "applied") return;
    expect(outcome.page.nodes[before.id]?.props.text).toBe(before.props.text);
  });

  it("generates the documented button example", () => {
    const { project, page } = projectWith(["button"]);
    const code = generatePageCode(project, page);
    expect(code).toContain(
      `<button className="px-6 py-3 font-medium text-white bg-[#2563eb] rounded-lg transition-colors cursor-pointer hover:bg-[#1d4ed8]" type="button">`,
    );
    expect(code).toContain("Découvrir nos services\n      </button>");
  });

  it("preserves layer names through JSX comments", () => {
    const { project, page } = projectWith(["navbar"]);
    const code = generatePageCode(project, page);
    expect(code).toContain("{/* Navbar */}");
    const outcome = syncCodeToPage(project, { ...page, nodes: { [page.rootId]: { ...page.nodes[page.rootId]!, children: [] } } }, code);
    expect(outcome.kind).toBe("applied");
    if (outcome.kind === "applied") expect(Object.values(outcome.page.nodes).some((n) => n.name === "Navbar")).toBe(true);
  });
});

describe("code outside the visual scope", () => {
  const { project, page } = projectWith(["heading"]);
  const wrap = (jsx: string, pre = "") => `${pre}export default function HomePage() {\n  return (\n    <main>${jsx}</main>\n  );\n}\n`;

  it("reports syntax errors with a position and does not touch the page", () => {
    const outcome = syncCodeToPage(project, page, wrap("<div>"));
    expect(outcome.kind).toBe("syntax-error");
    expect(outcome.diagnostics[0]!.line).toBeGreaterThan(0);
  });

  it.each([
    ["map", wrap(`{[1, 2].map((i) => <p key={i}>{i}</p>)}`)],
    ["hooks", `import { useState } from "react";\n${wrap("<p>x</p>")}`],
    ["event handler", wrap(`<button onClick={() => alert(1)}>x</button>`)],
    ["custom component", wrap(`<Card />`)],
    ["inline style", wrap(`<div style={{ color: "red" }} />`)],
    ["unsafe url", wrap(`<a href="javascript:alert(1)">x</a>`)],
    ["dangerouslySetInnerHTML", wrap(`<div dangerouslySetInnerHTML={{ __html: "<b>x</b>" }} />`)],
  ])("preserves the user's code for %s", (_name, code) => {
    const outcome = syncCodeToPage(project, page, code);
    expect(outcome.kind).toBe("preserved");
    if (outcome.kind !== "preserved") return;
    expect(outcome.page.codeOverride?.code).toBe(code);
    expect(outcome.page.nodes).toBe(page.nodes);
    expect(generatePageCode(project, outcome.page)).toBe(code);
  });

  it("keeps unknown Tailwind classes as preserved classes", () => {
    const outcome = syncCodeToPage(project, page, wrap(`<div className="p-4 backdrop-blur-sm md:p-8"></div>`));
    expect(outcome.kind).toBe("applied");
    if (outcome.kind !== "applied") return;
    const div = Object.values(outcome.page.nodes).find((n) => n.tag === "div")!;
    expect(div.extraClasses).toEqual(["backdrop-blur-sm", "md:p-8"]);
    expect(generatePageCode(project, outcome.page)).toContain(`className="p-4 backdrop-blur-sm md:p-8"`);
    expect(outcome.diagnostics.some((d) => d.severity === "warning" && d.message.includes("md:p-8"))).toBe(true);
  });

  it("normalizes mixed text content into spans", () => {
    const outcome = syncCodeToPage(project, page, `import { ArrowRight } from "lucide-react";\n${wrap(`<a href="/x">Learn more <ArrowRight className="size-4" /></a>`)}`);
    expect(outcome.kind).toBe("applied");
    if (outcome.kind !== "applied") return;
    const types = Object.values(outcome.page.nodes).map((n) => n.type).sort();
    expect(types).toEqual(["container", "icon", "link", "text"]);
  });
});
