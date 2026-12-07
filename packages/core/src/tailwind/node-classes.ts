/**
 * Composition of a node's full class list (base + hover + breakpoints +
 * animation + preserved classes) and the inverse parsing.
 */
import type { Animation, Breakpoint, SFNode, Style, StyleKey } from "../model/schema";
import { ANIMATION_PRESETS, CLASS_RE } from "../model/schema";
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

export const ANIMATION_KEYFRAMES_CSS = `@keyframes sf-fade-in { from { opacity: 0 } to { opacity: 1 } }
@keyframes sf-fade-out { from { opacity: 1 } to { opacity: 0 } }
@keyframes sf-slide-up { from { opacity: 0; translate: 0 24px } to { opacity: 1; translate: 0 0 } }
@keyframes sf-slide-down { from { opacity: 0; translate: 0 -24px } to { opacity: 1; translate: 0 0 } }
@keyframes sf-slide-left { from { opacity: 0; translate: 24px 0 } to { opacity: 1; translate: 0 0 } }
@keyframes sf-slide-right { from { opacity: 0; translate: -24px 0 } to { opacity: 1; translate: 0 0 } }
@keyframes sf-scale-in { from { opacity: 0; scale: 0.95 } to { opacity: 1; scale: 1 } }`;

export const SCROLL_TIMELINE_CLASSES = ["[animation-timeline:view()]", "[animation-range:entry_0%_cover_30%]"] as const;
const REDUCED_MOTION_CLASS = "motion-reduce:animate-none";
const ANIMATE_RE = /^animate-\[sf-([a-z-]+)_(\d+)ms_(linear|ease-in|ease-out|ease-in-out)_(\d+)ms_both\]$/;

export function animationClasses(a: Animation): string[] {
  const out = [`animate-[sf-${a.preset}_${a.duration}ms_${a.easing}_${a.delay}ms_both]`, REDUCED_MOTION_CLASS];
  if (a.trigger === "scroll") out.push(...SCROLL_TIMELINE_CLASSES);
  return out;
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
  let scroll = 0;
  let reduced = false;
  const keep = (c: string, message: string, severity: ClassDiagnostic["severity"] = "info") => {
    if (!CLASS_RE.test(c)) {
      result.diagnostics.push({ severity: "warning", className: c, message: "Invalid characters: class dropped" });
      return;
    }
    if (!result.extraClasses.includes(c)) result.extraClasses.push(c);
    result.diagnostics.push({ severity, className: c, message });
  };

  for (const cls of classes) {
    if (!cls) continue;
    const anim = ANIMATE_RE.exec(cls);
    if (anim && (ANIMATION_PRESETS as readonly string[]).includes(anim[1]!)) {
      result.animation = {
        preset: anim[1] as Animation["preset"],
        duration: Math.min(10000, Math.max(50, Number(anim[2]))),
        easing: anim[3] as Animation["easing"],
        delay: Math.min(10000, Number(anim[4])),
        trigger: "load",
      };
      continue;
    }
    if (cls === REDUCED_MOTION_CLASS) { reduced = true; continue; }
    if ((SCROLL_TIMELINE_CLASSES as readonly string[]).includes(cls)) { scroll++; continue; }

    const { variants, utility } = splitVariants(cls);
    const pairs = parseClass(utility, ctx);
    if (!pairs) {
      keep(cls, "Preserved: not editable in the visual panel");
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
          ? `Variant "${variants[0]}" is not part of the visual model (StudioFlow is desktop-first: use max-* variants)`
          : `No breakpoint defined below ${below}px: add one in project settings to edit this visually`, "warning");
        continue;
      }
    }
    if (!bucket) {
      keep(cls, "Stacked variants are preserved but not editable visually", "info");
      continue;
    }
    for (const [k, v] of pairs) bucket[k] = v;
  }
  if (result.animation && scroll >= 2) result.animation.trigger = "scroll";
  if (!result.animation && (scroll > 0 || reduced)) {
    if (reduced) keep(REDUCED_MOTION_CLASS, "Preserved");
    for (const c of SCROLL_TIMELINE_CLASSES) if (scroll) keep(c, "Preserved");
  }
  return result;
}
