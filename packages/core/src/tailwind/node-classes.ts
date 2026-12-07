/**
 * Composition of a node's full class list (base + hover + breakpoints +
 * animation + preserved classes) and the inverse parsing.
 */
import type { Animation, Breakpoint, SFNode, Style, StyleKey } from "../model/schema";
import { CLASS_RE } from "../model/schema";
import { EASING_CSS } from "../model/animations";
import { parseClass, styleToClasses } from "./properties";
import type { ThemeContext } from "./values";

const NAMED_BREAKPOINTS: Record<number, string> = { 640: "sm", 768: "md", 1024: "lg", 1280: "xl", 1536: "2xl" };

/** Desktop-first: styles of a breakpoint apply strictly below `below` px. */
export function breakpointVariant(bp: Pick<Breakpoint, "below">): string {
  const named = NAMED_BREAKPOINTS[bp.below];
  return named ? `max-${named}` : `max-[${bp.below}px]`;
}

export function variantToBelow(variant: string): number | null {
  const named = /^max-(sm|md|lg|xl|2xl)$/.exec(variant);
  if (named) {
    const entry = Object.entries(NAMED_BREAKPOINTS).find(([, n]) => n === named[1]);
    return entry ? Number(entry[0]) : null;
  }
  const arb = /^max-\[(\d+)px\]$/.exec(variant);
  return arb ? Number(arb[1]) : null;
}

/** Widest first, matching the order Tailwind v4 emits `max-*` variants in. */
export function sortBreakpoints(bps: Breakpoint[]): Breakpoint[] {
  return [...bps].sort((a, b) => b.below - a.below);
}

// ----------------------------------------------------------- animations

/** Scroll-driven: plays while the element enters the viewport. */
export const SCROLL_TIMELINE_CLASSES = ["[animation-timeline:view()]", "[animation-range:entry_0%_cover_30%]"] as const;
/** Scroll-driven: progress follows the scroll while the element crosses the viewport. */
export const SCRUB_TIMELINE_CLASSES = ["[animation-timeline:view()]", "[animation-range:cover_0%_cover_100%]"] as const;
const REDUCED_MOTION_CLASS = "motion-reduce:animate-none";
const EASING_BY_CSS = new Map(Object.entries(EASING_CSS).map(([k, v]) => [v, k as Animation["easing"]]));
const ANIMATE_RE =
  /^animate-\[sf-([a-z][a-z0-9-]*)_(\d+)ms_([a-z-]+|cubic-bezier\([-\d.,]+\))_(\d+)ms(?:_(infinite|\d+))?(?:_(reverse|alternate|alternate-reverse))?_both\]$/;

/** The `animate-[…]` utility of an animation (without trigger variants). */
export function animateUtility(a: Animation): string {
  const parts = [`sf-${a.preset}`, `${a.duration}ms`, EASING_CSS[a.easing], `${a.delay}ms`];
  if (a.iterations !== undefined && a.iterations !== 1) parts.push(a.iterations === 0 ? "infinite" : String(a.iterations));
  if (a.direction && a.direction !== "normal") parts.push(a.direction);
  parts.push("both");
  return `animate-[${parts.join("_")}]`;
}

export function animationClasses(a: Animation): string[] {
  const util = animateUtility(a);
  if (a.trigger === "hover") return [`motion-safe:hover:${util}`];
  const out = [util, REDUCED_MOTION_CLASS];
  if (a.trigger === "scroll") out.push(...SCROLL_TIMELINE_CLASSES);
  if (a.trigger === "scrub") out.push(...SCRUB_TIMELINE_CLASSES);
  return out;
}

function parseAnimateUtility(utility: string): Omit<Animation, "trigger"> | null {
  const m = ANIMATE_RE.exec(utility);
  if (!m) return null;
  const easing = EASING_BY_CSS.get(m[3]!);
  if (!easing) return null;
  const a: Omit<Animation, "trigger"> = {
    preset: m[1]!,
    duration: Math.min(20000, Math.max(50, Number(m[2]))),
    easing,
    delay: Math.min(20000, Number(m[4])),
  };
  if (m[5]) a.iterations = m[5] === "infinite" ? 0 : Math.min(100, Number(m[5]));
  if (m[6]) a.direction = m[6] as Animation["direction"];
  return a;
}

// ----------------------------------------------------------- compose

export function nodeClasses(node: Pick<SFNode, "style" | "hover" | "responsive" | "animation" | "extraClasses">, breakpoints: Breakpoint[]): string[] {
  const out = [...styleToClasses(node.style)];
  out.push(...styleToClasses(node.hover).map((c) => `hover:${c}`));
  for (const bp of sortBreakpoints(breakpoints)) {
    const s = node.responsive[bp.id];
    if (s) out.push(...styleToClasses(s).map((c) => `${breakpointVariant(bp)}:${c}`));
  }
  if (node.animation) out.push(...animationClasses(node.animation));
  for (const c of node.extraClasses) if (!out.includes(c)) out.push(c);
  return out;
}

/** Resolve the effective style for a viewport width (desktop-first cascade). */
export function resolveStyle(node: Pick<SFNode, "style" | "responsive">, viewportWidth: number, breakpoints: Breakpoint[]): Style {
  const merged: Style = { ...node.style };
  for (const bp of sortBreakpoints(breakpoints)) {
    if (viewportWidth < bp.below) Object.assign(merged, node.responsive[bp.id] ?? {});
  }
  return merged;
}

/** Which level defines the effective value of `key` at this viewport ("base", a breakpoint id, or null). */
export function styleSource(node: Pick<SFNode, "style" | "responsive">, key: StyleKey, viewportWidth: number, breakpoints: Breakpoint[]): string | null {
  let source: string | null = node.style[key] !== undefined ? "base" : null;
  for (const bp of sortBreakpoints(breakpoints)) {
    if (viewportWidth < bp.below && node.responsive[bp.id]?.[key] !== undefined) source = bp.id;
  }
  return source;
}

// ----------------------------------------------------------- parse

export interface ClassDiagnostic {
  severity: "info" | "warning";
  className: string;
  message: string;
}

export interface ParsedClasses {
  style: Style;
  hover: Style;
  responsive: Record<string, Style>;
  animation?: Animation;
  extraClasses: string[];
  diagnostics: ClassDiagnostic[];
}

/** Split "max-md:hover:bg-[#fff]" into variants and utility, ignoring ':' inside brackets. */
export function splitVariants(cls: string): { variants: string[]; utility: string } {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of cls) {
    if (ch === "[" || ch === "(") depth++;
    if (ch === "]" || ch === ")") depth--;
    if (ch === ":" && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  parts.push(cur);
  const utility = parts.pop() ?? "";
  return { variants: parts, utility };
}

export function parseClassList(classes: string[], breakpoints: Breakpoint[], ctx: ThemeContext): ParsedClasses {
  const result: ParsedClasses = { style: {}, hover: {}, responsive: {}, extraClasses: [], diagnostics: [] };
  const byBelow = new Map(breakpoints.map((b) => [b.below, b]));
  let timeline = false;
  let range: "scroll" | "scrub" | null = null;
  let reduced = false;
  const keep = (c: string, message: string, severity: ClassDiagnostic["severity"] = "info") => {
    if (!CLASS_RE.test(c)) {
      result.diagnostics.push({ severity: "warning", className: c, message: "Caractères invalides : classe ignorée" });
      return;
    }
    if (!result.extraClasses.includes(c)) result.extraClasses.push(c);
    result.diagnostics.push({ severity, className: c, message });
  };

  for (const cls of classes) {
    if (!cls) continue;
    const loadAnim = parseAnimateUtility(cls);
    if (loadAnim) {
      result.animation = { ...loadAnim, trigger: "load" };
      continue;
    }
    if (cls.startsWith("motion-safe:hover:animate-[")) {
      const hoverAnim = parseAnimateUtility(cls.slice("motion-safe:hover:".length));
      if (hoverAnim) {
        result.animation = { ...hoverAnim, trigger: "hover" };
        continue;
      }
    }
    if (cls === REDUCED_MOTION_CLASS) { reduced = true; continue; }
    if (cls === SCROLL_TIMELINE_CLASSES[0]) { timeline = true; continue; }
    if (cls === SCROLL_TIMELINE_CLASSES[1]) { range = "scroll"; continue; }
    if (cls === SCRUB_TIMELINE_CLASSES[1]) { range = "scrub"; continue; }

    const { variants, utility } = splitVariants(cls);
    const pairs = parseClass(utility, ctx);
    if (!pairs) {
      keep(cls, "Conservée : non modifiable dans le panneau visuel");
      continue;
    }
    let bucket: Style | null = null;
    if (variants.length === 0) bucket = result.style;
    else if (variants.length === 1 && variants[0] === "hover") bucket = result.hover;
    else if (variants.length === 1) {
      const below = variantToBelow(variants[0]!);
      const bp = below === null ? undefined : byBelow.get(below);
      if (bp) bucket = result.responsive[bp.id] ??= {};
      else {
        keep(cls, below === null
          ? `La variante « ${variants[0]} » ne fait pas partie du modèle visuel (StudioFlow est desktop d'abord : utilisez les variantes max-*)`
          : `Aucune taille d'écran définie sous ${below}px : ajoutez-en une dans les réglages pour l'éditer visuellement`, "warning");
        continue;
      }
    }
    if (!bucket) {
      keep(cls, "Les variantes combinées sont conservées mais non modifiables visuellement", "info");
      continue;
    }
    for (const [k, v] of pairs) bucket[k] = v;
  }
  const anim = result.animation;
  if (anim && anim.trigger === "load" && timeline && range) anim.trigger = range;
  else {
    // Orphan animation helpers are preserved verbatim.
    if (reduced && (!anim || anim.trigger === "hover")) keep(REDUCED_MOTION_CLASS, "Conservée");
    if (timeline && !(anim && anim.trigger !== "hover" && range)) keep(SCROLL_TIMELINE_CLASSES[0], "Conservée");
    if (range && !(anim && timeline)) keep(range === "scroll" ? SCROLL_TIMELINE_CLASSES[1] : SCRUB_TIMELINE_CLASSES[1], "Conservée");
  }
  return result;
}
