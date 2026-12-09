"use client";
import {
  INTERACTIONS_JS, SCENE3D_JS, pageHasScenes, projectAnimationCss, threeImportMap, TEXT_OR_CHILDREN_TYPES, TEXT_TYPES, elementTag, nodeClasses, sanitizeUrl, type Page, type Project, type SFNode,
} from "@studioflow/core";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SITE_ICONS } from "../site-icons";
import { assetUrl } from "../store";

/**
 * Static HTML for the sandboxed preview, built from the document model with the
 * exact same class lists as the generated code. No user code is executed.
 */
function toReact(project: Project, page: Page, id: string, origin: string): ReactNode {
  const n: SFNode | undefined = page.nodes[id];
  if (!n) return null;
  const className = nodeClasses(n, project.breakpoints).join(" ") || undefined;
  const url = (v?: string) => (v ? origin + (assetUrl(project.id, sanitizeUrl(v)) ?? "") : undefined);
  const abs = (v?: string) => (v?.startsWith("/assets/") ? url(v) : v ? sanitizeUrl(v) : undefined);
  const key = id;
  const common: Record<string, unknown> = { key, className, id: n.props.elementId, title: n.props.title, role: n.props.role, "aria-label": n.props.ariaLabel,
    hidden: n.props.hidden === "true" || undefined, "data-sf-action": n.props.clickAction, "data-sf-target": n.props.clickTarget,
    "data-sf-3d": n.props.sceneShape, "data-sf-3d-color": n.props.sceneColor, "data-sf-3d-model": abs(n.props.sceneModel), "data-sf-3d-spin": n.props.sceneSpin };
  switch (n.type) {
    case "image": return createElement("img", { ...common, src: abs(n.props.src), alt: n.props.alt ?? "", loading: n.props.loading });
    case "video": return createElement("video", { ...common, src: abs(n.props.src), poster: abs(n.props.poster), controls: n.props.controls === "true", autoPlay: n.props.autoPlay === "true", muted: n.props.muted === "true" || n.props.autoPlay === "true", loop: n.props.loop === "true", playsInline: true });
    case "icon": {
      const Icon = SITE_ICONS[n.props.icon ?? ""] ?? SITE_ICONS.Star!;
      return createElement(Icon, { key, className, "aria-hidden": true });
    }
    case "divider": return createElement("hr", common);
    case "spacer": return createElement("div", { ...common, "aria-hidden": true });
    case "input": return createElement("input", { ...common, type: n.props.inputType ?? "text", name: n.props.name, placeholder: n.props.placeholder, required: n.props.required === "true" });
    case "textarea": return createElement("textarea", { ...common, name: n.props.name, placeholder: n.props.placeholder, rows: Number(n.props.rows) || undefined });
  }
  const extra: Record<string, unknown> = {};
  if (n.type === "link") Object.assign(extra, { href: n.props.href?.startsWith("/") && !n.props.href.startsWith("/assets/") ? `#route:${n.props.href}` : sanitizeUrl(n.props.href), target: n.props.target });
  if (n.type === "button") extra.type = n.props.buttonType ?? "button";
  if (n.type === "label") extra.htmlFor = n.props.htmlFor;
  const text = TEXT_TYPES.has(n.type) || (TEXT_OR_CHILDREN_TYPES.has(n.type) && n.props.text !== undefined);
  return createElement(elementTag(n), { ...common, ...extra }, text ? n.props.text : n.children.map((c) => toReact(project, page, c, origin)));
}

/** `scrollY`: restore this scroll position (live client view, rebuilt on every save). */
export function buildPreviewHtml(project: Project, page: Page, origin: string, opts: { scrollY?: number } = {}): string {
  const y = Math.max(0, Math.round(opts.scrollY ?? 0));
  const body = renderToStaticMarkup(<>{toReact(project, page, page.rootId, origin)}</>);
  const theme = [
    ...Object.entries(project.tokens.colors).map(([k, v]) => `--color-${k}: ${v};`),
    ...Object.entries(project.tokens.fonts).map(([k, v]) => `--font-${k}: ${v};`),
  ].join(" ");
  const fonts = project.assets.filter((a) => a.kind === "font")
    .map((a) => `@font-face { font-family: ${JSON.stringify(a.name)}; src: url("${origin}${assetUrl(project.id, `/assets/${a.fileName}`)}"); }`).join("\n");
  // The iframe has an opaque origin (sandbox without allow-same-origin): the only script is the
  // locally served Tailwind compiler and StudioFlow's own interactions runtime; internal links are
  // intercepted and reported to the editor.
  return `<!doctype html><html lang="${project.settings.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(page.seo.title || page.name)}</title>
<script src="${origin}/vendor/tailwind"></script>
<style type="text/tailwindcss">@theme { ${theme} }
${fonts}
${projectAnimationCss(project)}</style>
<style>body{margin:0;-webkit-font-smoothing:antialiased}</style>
</head><body>${body}
<script>document.addEventListener("click",function(e){var a=e.target.closest("a");if(!a)return;var h=a.getAttribute("href")||"";if(h.indexOf("#route:")===0){e.preventDefault();parent.postMessage({type:"sf-navigate",path:h.slice(7)},"*");}else if(h.charAt(0)!=="#"){e.preventDefault();}});document.addEventListener("submit",function(e){e.preventDefault();});var st;addEventListener("scroll",function(){clearTimeout(st);st=setTimeout(function(){parent.postMessage({type:"sf-scroll",y:scrollY},"*");},120);},{passive:true});${y ? `addEventListener("load",function(){scrollTo(0,${y});setTimeout(function(){scrollTo(0,${y});},250);});` : ""}</script>
<script>${INTERACTIONS_JS}</script>${pageHasScenes(page) ? `
<script type="importmap">${threeImportMap(`${origin}/vendor/three/`)}</script>
<script type="module">${SCENE3D_JS}</script>` : ""}
</body></html>`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}
