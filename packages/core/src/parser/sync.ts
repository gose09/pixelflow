import type { Page, Project } from "../model/schema";
import { checkTreeIntegrity } from "../model/tree";
import { createThemeContext } from "../tailwind/values";
import { buildNodes, parsePageCode, type Diagnostic } from "./parse";

export type SyncOutcome =
  /** The code was fully understood: the page tree was rebuilt from it. */
  | { kind: "applied"; page: Page; diagnostics: Diagnostic[] }
  /** Syntax error: nothing changes, the user keeps editing. */
  | { kind: "syntax-error"; diagnostics: Diagnostic[] }
  /** Valid code outside the visual scope: preserved verbatim as the page's code override. */
  | { kind: "preserved"; page: Page; diagnostics: Diagnostic[] };

/**
 * Apply edited page code to a page. Pure: returns a new page object and never
 * mutates its input.
 */
export function syncCodeToPage(project: Pick<Project, "breakpoints" | "tokens">, page: Page, code: string): SyncOutcome {
  const parsed = parsePageCode(code);
  if (parsed.status === "syntax-error") return { kind: "syntax-error", diagnostics: parsed.diagnostics };
  const preserve = (diagnostics: Diagnostic[]): SyncOutcome => ({
    kind: "preserved",
    diagnostics,
    page: { ...page, codeOverride: { code, reason: diagnostics.find((d) => d.severity === "error")?.message ?? "Hors périmètre visuel" } },
  });
  if (parsed.status === "unsupported") return preserve(parsed.diagnostics);

  const built = buildNodes(parsed.ir, {
    breakpoints: project.breakpoints,
    theme: createThemeContext(project.tokens),
    previous: page.nodes,
    previousRootId: page.rootId,
  });
  if ("error" in built) return preserve([built.error]);
  const issues = checkTreeIntegrity(built.nodes, built.rootId);
  if (issues.length) return preserve(issues.map((i) => ({ severity: "error", message: i.message, line: 1, column: 1 })));

  const next: Page = { ...page, rootId: built.rootId, nodes: built.nodes };
  delete next.codeOverride;
  return { kind: "applied", page: next, diagnostics: built.diagnostics };
}
