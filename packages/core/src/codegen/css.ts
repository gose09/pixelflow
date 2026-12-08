/**
 * Model → plain CSS (for the HTML + CSS and React + CSS Modules targets).
 * Mirrors what the Tailwind classes of the same node produce: base style,
 * :hover, desktop-first breakpoints (`width < N px`) and animations.
 */
import { EASING_CSS, projectAnimationCss } from "../model/animations";
import type { Animation, Breakpoint, Project, SFNode, Style } from "../model/schema";
import { sortBreakpoints } from "../tailwind/node-classes";
import { styleToCss } from "../tailwind/properties";
import { createThemeContext, type ThemeContext } from "../tailwind/values";

const kebab = (prop: string) => prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

/** Theme context where the project's tokens resolve to CSS variables (`var(--color-primary)`). */
export function cssThemeContext(project: Pick<Project, "tokens">): ThemeContext {
  const ctx = createThemeContext(project.tokens);
  for (const k of Object.keys(project.tokens.colors)) ctx.colors[k] = `var(--color-${k})`;
  for (const k of Object.keys(project.tokens.fonts)) ctx.fonts[k] = `var(--font-${k})`;
  return ctx;
}

function block(selector: string, style: Style, ctx: ThemeContext, indent = ""): string | null {
  const decls = Object.entries(styleToCss(style, ctx)).filter(([, v]) => v !== undefined && v !== "");
  if (!decls.length) return null;
  return `${indent}${selector} {\n${decls.map(([k, v]) => `${indent}  ${kebab(k)}: ${v};`).join("\n")}\n${indent}}`;
}

export function animationShorthand(a: Animation): string {
  const iterations = a.iterations === 0 ? "infinite" : String(a.iterations ?? 1);
  return `sf-${a.preset} ${a.duration}ms ${EASING_CSS[a.easing]} ${a.delay}ms ${iterations} ${a.direction ?? "normal"} both`;
}

/** Does this node need a class at all? */
export function hasCss(node: SFNode): boolean {
  return (
    Object.keys(node.style).length > 0 || Object.keys(node.hover).length > 0 || !!node.animation ||
    Object.values(node.responsive).some((s) => Object.keys(s).length > 0) || node.extraClasses.length > 0
  );
}

/** CSS rules of one node under `selector` (e.g. `.hero-title`). */
export function nodeCssRules(node: SFNode, selector: string, breakpoints: Breakpoint[], ctx: ThemeContext): string[] {
  const rules: string[] = [];
  const base = block(selector, node.style, ctx);
  if (base) rules.push(base);
  // Tailwind's text-* keeps an explicit leading-* (--tw-leading): a font size
  // changed on hover or below a breakpoint must not reset the line height.
  let leading = node.style.lineHeight;
  const keepLeading = (s: Style): Style => (s.fontSize && s.lineHeight === undefined && leading ? { ...s, lineHeight: leading } : s);
  const hover = block(`${selector}:hover`, keepLeading(node.hover), ctx);
  if (hover) rules.push(hover);
  for (const bp of sortBreakpoints(breakpoints)) {
    const s = node.responsive[bp.id];
    if (!s) continue;
    const inner = block(selector, keepLeading(s), ctx, "  ");
    if (s.lineHeight) leading = s.lineHeight;
    if (inner) rules.push(`@media (width < ${bp.below}px) {\n${inner}\n}`);
  }
  const a = node.animation;
  if (a) {
    const anim = animationShorthand(a);
    if (a.trigger === "hover") {
      rules.push(`@media (prefers-reduced-motion: no-preference) {\n  ${selector}:hover {\n    animation: ${anim};\n  }\n}`);
    } else {
      const timeline =
        a.trigger === "scroll" ? ["animation-timeline: view();", "animation-range: entry 0% cover 30%;"]
        : a.trigger === "scrub" ? ["animation-timeline: view();", "animation-range: cover 0% cover 100%;"]
        : [];
      // The shorthand resets animation-timeline: declare the timeline after it.
      rules.push(`${selector} {\n  animation: ${anim};${timeline.map((t) => `\n  ${t}`).join("")}\n}`);
      rules.push(`@media (prefers-reduced-motion: reduce) {\n  ${selector} {\n    animation: none;\n  }\n}`);
    }
  }
  if (node.extraClasses.length) {
    rules.push(`/* ${selector} : classes Tailwind non converties : ${node.extraClasses.join(" ").replace(/\*\//g, "")} */`);
  }
  return rules;
}

/** Minimal reset equivalent to Tailwind's preflight, so plain CSS renders like the canvas. */
export const RESET_CSS = `*, ::before, ::after { box-sizing: border-box; margin: 0; padding: 0; border: 0 solid; }
html { line-height: 1.5; -webkit-text-size-adjust: 100%; font-family: ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"; }
h1, h2, h3, h4, h5, h6 { font-size: inherit; font-weight: inherit; }
a { color: inherit; text-decoration: inherit; }
b, strong { font-weight: bolder; }
img, svg, video { display: block; vertical-align: middle; max-width: 100%; height: auto; }
button, input, textarea, select { font: inherit; color: inherit; background-color: transparent; border-radius: 0; }
button { cursor: pointer; }
ol, ul { list-style: none; }
hr { height: 0; color: inherit; border-top-width: 1px; }
textarea { resize: vertical; }
[hidden]:where(:not([hidden="until-found"])) { display: none !important; }
input::placeholder, textarea::placeholder { opacity: 1; color: color-mix(in oklab, currentColor 50%, transparent); }`;

/** Design tokens as CSS variables. */
export function tokensCss(project: Pick<Project, "tokens">): string {
  const lines = [
    ...Object.entries(project.tokens.colors).map(([k, v]) => `  --color-${k}: ${v};`),
    ...Object.entries(project.tokens.fonts).map(([k, v]) => `  --font-${k}: ${v};`),
  ];
  return lines.length ? `:root {\n${lines.join("\n")}\n}` : "";
}

/** Font files uploaded in the project. `prefix` is the path to the assets folder. */
export function fontFacesCss(project: Pick<Project, "assets">, prefix = "/assets/"): string {
  return project.assets
    .filter((a) => a.kind === "font")
    .map((a) => `@font-face {\n  font-family: ${JSON.stringify(a.name)};\n  src: url("${prefix}${a.fileName}");\n  font-display: swap;\n}`)
    .join("\n");
}

/** Site-wide stylesheet of the plain CSS targets: reset, tokens, fonts, animation timelines. */
export function siteCss(project: Pick<Project, "tokens" | "assets" | "animations">, assetPrefix = "/assets/"): string {
  return [
    `/* Feuille de style générée par StudioFlow */`,
    RESET_CSS,
    tokensCss(project),
    fontFacesCss(project, assetPrefix),
    `/* Timelines d'animation */`,
    projectAnimationCss(project),
    ``,
  ].filter((s) => s !== "").join("\n\n");
}

const DEFAULT_NAMES: Partial<Record<SFNode["type"], string>> = {
  heading: "title", text: "text", button: "button", link: "link", image: "image", video: "video", icon: "icon",
  divider: "divider", spacer: "spacer", form: "form", input: "input", textarea: "textarea", label: "label",
};

/**
 * Readable, unique class names per node: from the layer name ("Hero" → hero),
 * else the tag or the type. `camel` for CSS Modules (styles.heroTitle).
 */
export function createClassNamer(style: "kebab" | "camel" = "kebab") {
  const used = new Set<string>();
  const byId = new Map<string, string>();
  return (node: SFNode): string => {
    const known = byId.get(node.id);
    if (known) return known;
    const raw = node.name ?? (node.type === "container" ? (node.tag && node.tag !== "div" ? node.tag : "box") : DEFAULT_NAMES[node.type] ?? node.type);
    const words = raw.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 4);
    let base = (style === "camel" ? words.map((w, i) => (i ? w[0]!.toUpperCase() + w.slice(1) : w)).join("") : words.join("-")) || "box";
    if (/^\d/.test(base)) base = `n${base}`;
    let name = base;
    for (let i = 2; used.has(name); i++) name = style === "camel" ? `${base}${i}` : `${base}-${i}`;
    used.add(name);
    byId.set(node.id, name);
    return name;
  };
}
