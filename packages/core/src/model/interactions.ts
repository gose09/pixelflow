/**
 * Click interactions without framework code: an element carries
 * `data-sf-action` + `data-sf-target` (the HTML id of another element) and the
 * target may start `hidden`. A tiny shared script (INTERACTIONS_JS) handles the
 * clicks in every export language and in the preview. Plain attributes keep the
 * React code declarative, so design ⇄ code sync is unaffected.
 */
import type { Page, Project, SFNode } from "./schema";

export const CLICK_ACTIONS = ["toggle", "show", "hide", "tab"] as const;
export type ClickAction = (typeof CLICK_ACTIONS)[number];

export const CLICK_ACTION_LABELS: Record<ClickAction, string> = {
  toggle: "Afficher / masquer (bascule)",
  show: "Afficher",
  hide: "Masquer",
  tab: "Onglet : afficher, masquer ses voisins",
};

export function isClickAction(v: unknown): v is ClickAction {
  return typeof v === "string" && (CLICK_ACTIONS as readonly string[]).includes(v);
}

/** Does this page / project need the interactions script? */
export function pageHasInteractions(page: Pick<Page, "nodes">): boolean {
  return Object.values(page.nodes).some((n) => isClickAction(n.props.clickAction) && !!n.props.clickTarget);
}
export function projectHasInteractions(project: Pick<Project, "pages">): boolean {
  return project.pages.some((p) => !p.codeOverride && pageHasInteractions(p));
}

const slug = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

/** The HTML id of a node, created from its layer name if missing (unique in the page). */
export function ensureElementId(page: Page, nodeId: string): string {
  const node = page.nodes[nodeId];
  if (!node) throw new Error(`Unknown node ${nodeId}`);
  if (node.props.elementId) return node.props.elementId;
  const taken = new Set(Object.values(page.nodes).map((n) => n.props.elementId).filter(Boolean));
  const base = slug(node.name ?? node.type) || "element";
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  node.props.elementId = id;
  return id;
}

/** Element targeted by a click action, if it exists in the page. */
export function clickTargetNode(page: Pick<Page, "nodes">, node: SFNode): SFNode | undefined {
  const id = node.props.clickTarget;
  return id ? Object.values(page.nodes).find((n) => n.props.elementId === id) : undefined;
}

/**
 * Runtime (vanilla JS, ~1 KB): delegated click handler + ARIA states.
 * `tab` shows the target and hides its siblings (tab panels share a parent).
 */
export const INTERACTIONS_JS = `// Interactions au clic générées par StudioFlow : data-sf-action="toggle|show|hide|tab" + data-sf-target="<id>".
(function () {
  if (typeof document === "undefined" || window.__sfInteractions) return;
  window.__sfInteractions = true;
  function target(el) { return document.getElementById(el.getAttribute("data-sf-target") || ""); }
  function sync() {
    document.querySelectorAll("[data-sf-action][data-sf-target]").forEach(function (el) {
      var t = target(el);
      if (!t) return;
      el.setAttribute("aria-controls", t.id);
      var action = el.getAttribute("data-sf-action");
      if (action === "tab") el.setAttribute("aria-selected", String(!t.hidden));
      else if (action === "toggle") el.setAttribute("aria-expanded", String(!t.hidden));
    });
  }
  document.addEventListener("click", function (e) {
    var el = e.target instanceof Element ? e.target.closest("[data-sf-action]") : null;
    var t = el && target(el);
    if (!t) return;
    if (el.tagName === "A" && (el.getAttribute("href") || "#") === "#") e.preventDefault();
    var action = el.getAttribute("data-sf-action");
    if (action === "toggle") t.hidden = !t.hidden;
    else if (action === "show") t.hidden = false;
    else if (action === "hide") t.hidden = true;
    else if (action === "tab" && t.parentElement) {
      Array.prototype.forEach.call(t.parentElement.children, function (c) { c.hidden = c !== t; });
    }
    sync();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync);
  else sync();
})();
`;
