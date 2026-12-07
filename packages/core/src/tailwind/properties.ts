/**
 * Bidirectional mapping between the document `Style` dictionary, Tailwind v4
 * utility classes and plain CSS.
 *
 *   style value ──toClasses──▶ "px-6 py-3 bg-primary rounded-lg"
 *   class       ──parseClass─▶ [["paddingLeft","24px"], …]
 *   style value ──styleToCss─▶ { paddingLeft: "24px", … } (canvas)
 *
 * Every mapping is tested for round-trip stability in properties.test.ts.
 */
import type { Style, StyleKey } from "../model/schema";
import { STYLE_KEYS } from "../model/schema";
import { TW_THEME } from "./theme.generated";
import {
  decodeArbitrary,
  encodeArbitrary,
  isColorLiteral,
  isKnownColorToken,
  isLengthLiteral,
  negate,
  pxToSpacingToken,
  resolveColor,
  spacingTokenToPx,
  type ThemeContext,
} from "./values";

type Pair = [StyleKey, string];

// ======================================================================= enums

/** style value -> class, for keys with a closed set of values. */
export const ENUM_CLASSES: Partial<Record<StyleKey, Record<string, string>>> = {
  display: { block: "block", flex: "flex", grid: "grid", "inline-block": "inline-block", inline: "inline", "inline-flex": "inline-flex", none: "hidden" },
  flexDirection: { row: "flex-row", column: "flex-col", "row-reverse": "flex-row-reverse", "column-reverse": "flex-col-reverse" },
  flexWrap: { wrap: "flex-wrap", nowrap: "flex-nowrap", "wrap-reverse": "flex-wrap-reverse" },
  justifyContent: {
    "flex-start": "justify-start", center: "justify-center", "flex-end": "justify-end",
    "space-between": "justify-between", "space-around": "justify-around", "space-evenly": "justify-evenly", stretch: "justify-stretch",
  },
  alignItems: { "flex-start": "items-start", center: "items-center", "flex-end": "items-end", stretch: "items-stretch", baseline: "items-baseline" },
  flex: { "1": "flex-1", auto: "flex-auto", initial: "flex-initial", none: "flex-none" },
  position: { static: "static", relative: "relative", absolute: "absolute", fixed: "fixed", sticky: "sticky" },
  overflow: { visible: "overflow-visible", hidden: "overflow-hidden", auto: "overflow-auto", scroll: "overflow-scroll", clip: "overflow-clip" },
  textAlign: { left: "text-left", center: "text-center", right: "text-right", justify: "text-justify" },
  textTransform: { uppercase: "uppercase", lowercase: "lowercase", capitalize: "capitalize", none: "normal-case" },
  textDecoration: { underline: "underline", "line-through": "line-through", none: "no-underline" },
  fontStyle: { italic: "italic", normal: "not-italic" },
  borderStyle: { solid: "border-solid", dashed: "border-dashed", dotted: "border-dotted", double: "border-double", none: "border-none" },
  objectFit: { cover: "object-cover", contain: "object-contain", fill: "object-fill", none: "object-none", "scale-down": "object-scale-down" },
  gradientDirection: {
    "to-t": "bg-linear-to-t", "to-tr": "bg-linear-to-tr", "to-r": "bg-linear-to-r", "to-br": "bg-linear-to-br",
    "to-b": "bg-linear-to-b", "to-bl": "bg-linear-to-bl", "to-l": "bg-linear-to-l", "to-tl": "bg-linear-to-tl",
  },
  transition: {
    default: "transition", all: "transition-all", colors: "transition-colors", opacity: "transition-opacity",
    shadow: "transition-shadow", transform: "transition-transform", none: "transition-none",
  },
  ease: { linear: "ease-linear", in: "ease-in", out: "ease-out", "in-out": "ease-in-out" },
  cursor: { pointer: "cursor-pointer", default: "cursor-default", "not-allowed": "cursor-not-allowed", text: "cursor-text", move: "cursor-move", grab: "cursor-grab" },
  aspectRatio: { square: "aspect-square", video: "aspect-video", auto: "aspect-auto" },
};

const CLASS_TO_ENUM = new Map<string, Pair>();
for (const [key, table] of Object.entries(ENUM_CLASSES) as [StyleKey, Record<string, string>][]) {
  for (const [value, cls] of Object.entries(table)) CLASS_TO_ENUM.set(cls, [key, value]);
}
// Bare utilities that mean "default token".
CLASS_TO_ENUM.set("border", ["borderWidth", "1px"]);
CLASS_TO_ENUM.set("border-t", ["borderTopWidth", "1px"]);
CLASS_TO_ENUM.set("border-b", ["borderBottomWidth", "1px"]);
CLASS_TO_ENUM.set("rounded", ["borderRadius", "sm"]);
CLASS_TO_ENUM.set("shadow", ["boxShadow", "sm"]);

// ======================================================================= scales

const SIZE_KEYWORDS: Record<string, { w: string; h: string }> = {
  full: { w: "100%", h: "100%" },
  screen: { w: "100vw", h: "100vh" },
  dvh: { w: "100dvh", h: "100dvh" },
  svh: { w: "100svh", h: "100svh" },
  dvw: { w: "100dvw", h: "100dvw" },
  auto: { w: "auto", h: "auto" },
  fit: { w: "fit-content", h: "fit-content" },
  min: { w: "min-content", h: "min-content" },
  max: { w: "max-content", h: "max-content" },
  prose: { w: "65ch", h: "65ch" },
  none: { w: "none", h: "none" },
};
const FRACTION_RE = /^([1-9]|1[0-2])\/([2-9]|1[0-2])$/;

const LEADING_TOKENS: Record<string, string> = { none: "1", ...TW_THEME.leading };
const Z_TOKENS = new Set(["0", "10", "20", "30", "40", "50", "auto"]);

const SIZE_PREFIX: Partial<Record<StyleKey, string>> = {
  width: "w", height: "h", minWidth: "min-w", maxWidth: "max-w", minHeight: "min-h", maxHeight: "max-h",
};
const INSET_PREFIX: Partial<Record<StyleKey, string>> = { top: "top", right: "right", bottom: "bottom", left: "left" };
const COLOR_PREFIX: Partial<Record<StyleKey, string>> = {
  backgroundColor: "bg", color: "text", borderColor: "border", gradientFrom: "from", gradientTo: "to",
};

// ======================================================================= value -> class

function spacingClass(prefix: string, value: string, opts: { keywords?: string[]; fractions?: boolean } = {}): string {
  const v = value.trim();
  if (opts.keywords?.includes(v)) return `${prefix}-${v}`;
  if (opts.fractions && FRACTION_RE.test(v)) return `${prefix}-${v}`;
  const negative = v.startsWith("-");
  const abs = negative ? v.slice(1) : v;
  const token = pxToSpacingToken(abs);
  if (token !== null) return `${negative && token !== "0" ? "-" : ""}${prefix}-${token}`;
  return `${prefix}-${encodeArbitrary(v)}`;
}

function sizeClass(prefix: string, value: string): string {
  const v = value.trim();
  if (v in SIZE_KEYWORDS || v in TW_THEME.container || FRACTION_RE.test(v)) return `${prefix}-${v}`;
  return spacingClass(prefix, v);
}

function tokenOrArbitrary(prefix: string, value: string, tokens: Record<string, unknown> | Set<string>): string {
  const has = tokens instanceof Set ? tokens.has(value) : value in tokens;
  return has ? `${prefix}-${value}` : `${prefix}-${encodeArbitrary(value)}`;
}

function colorClass(prefix: string, value: string): string {
  return isColorLiteral(value) ? `${prefix}-${encodeArbitrary(value)}` : `${prefix}-${value}`;
}

function borderWidthClass(prefix: string, value: string): string {
  if (value === "1px") return prefix;
  const m = /^(\d+)px$/.exec(value);
  return m ? `${prefix}-${m[1]}` : `${prefix}-${encodeArbitrary(value)}`;
}

/** Classes for a single non-box key. Box keys (margin/padding) are handled by `styleToClasses`. */
export function valueToClass(key: StyleKey, value: string): string {
  const enumTable = ENUM_CLASSES[key];
  if (enumTable) {
    const cls = enumTable[value];
    if (cls) return cls;
    if (key === "aspectRatio") return `aspect-${encodeArbitrary(value)}`;
    return arbitraryProperty(key, value);
  }
  const sizePrefix = SIZE_PREFIX[key];
  if (sizePrefix) return sizeClass(sizePrefix, value);
  const insetPrefix = INSET_PREFIX[key];
  if (insetPrefix) return spacingClass(insetPrefix, value, { keywords: ["auto", "full"], fractions: true });
  const colorPrefix = COLOR_PREFIX[key];
  if (colorPrefix) return colorClass(colorPrefix, value);

  switch (key) {
    case "gap":
      return spacingClass("gap", value);
    case "translateY":
      return spacingClass("translate-y", value, { keywords: ["full"], fractions: true });
    case "zIndex": {
      if (Z_TOKENS.has(value)) return `z-${value}`;
      if (/^-(10|20|30|40|50)$/.test(value)) return `-z-${value.slice(1)}`;
      return `z-${encodeArbitrary(value)}`;
    }
    case "order":
      if (["first", "last", "none"].includes(value) || /^\d+$/.test(value)) return `order-${value}`;
      return `order-${encodeArbitrary(value)}`;
    case "gridTemplateColumns":
      return /^\d+$/.test(value) || value === "none" || value === "subgrid" ? `grid-cols-${value}` : `grid-cols-${encodeArbitrary(value)}`;
    case "gridColumn":
      return /^\d+$/.test(value) || value === "full" ? `col-span-${value}` : `col-span-${encodeArbitrary(value)}`;
    case "fontSize":
      return value in TW_THEME.fontSize ? `text-${value}` : `text-${encodeArbitrary(isLengthLiteral(value) ? value : `length:${value}`)}`;
    case "fontWeight":
      return value in TW_THEME.fontWeight ? `font-${value}` : `font-${encodeArbitrary(value)}`;
    case "fontFamily":
      return /^[a-z][a-z0-9-]*$/.test(value) ? `font-${value}` : `font-${encodeArbitrary(value)}`;
    case "lineHeight": {
      if (value in LEADING_TOKENS) return `leading-${value}`;
      const token = pxToSpacingToken(value);
      return token !== null && token !== "px" ? `leading-${token}` : `leading-${encodeArbitrary(value)}`;
    }
    case "letterSpacing":
      return tokenOrArbitrary("tracking", value, TW_THEME.tracking);
    case "opacity":
      return /^\d{1,3}$/.test(value) ? `opacity-${value}` : `opacity-${encodeArbitrary(value)}`;
    case "borderWidth":
      return borderWidthClass("border", value);
    case "borderTopWidth":
      return borderWidthClass("border-t", value);
    case "borderBottomWidth":
      return borderWidthClass("border-b", value);
    case "borderRadius":
      return value in TW_THEME.radius || value === "none" || value === "full" ? `rounded-${value}` : `rounded-${encodeArbitrary(value)}`;
    case "boxShadow":
      return value in TW_THEME.shadow || value === "none" ? `shadow-${value}` : `shadow-${encodeArbitrary(value)}`;
    case "scale":
      return /^\d+$/.test(value) ? `scale-${value}` : `scale-${encodeArbitrary(value)}`;
    case "duration":
      return /^\d+$/.test(value) ? `duration-${value}` : `duration-${encodeArbitrary(value)}`;
    default:
      return arbitraryProperty(key, value);
  }
}

function kebab(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}
function arbitraryProperty(key: StyleKey, value: string): string {
  return `[${kebab(key)}:${value.replace(/\s+/g, "_")}]`;
}

type Box = "margin" | "padding";
const SIDES = ["Top", "Right", "Bottom", "Left"] as const;

function boxClasses(style: Style, box: Box): string[] {
  const p = box === "margin" ? "m" : "p";
  const v = (side: (typeof SIDES)[number]) => style[`${box}${side}` as StyleKey];
  const [t, r, b, l] = SIDES.map(v);
  const enc = (prefix: string, value: string) =>
    spacingClass(prefix, value, box === "margin" ? { keywords: ["auto"] } : {});
  if (t !== undefined && t === r && r === b && b === l) return [enc(p, t)];
  const out: string[] = [];
  if (l !== undefined && l === r) out.push(enc(`${p}x`, l));
  else {
    if (r !== undefined) out.push(enc(`${p}r`, r));
    if (l !== undefined) out.push(enc(`${p}l`, l));
  }
  if (t !== undefined && t === b) out.push(enc(`${p}y`, t));
  else {
    if (t !== undefined) out.push(enc(`${p}t`, t));
    if (b !== undefined) out.push(enc(`${p}b`, b));
  }
  // Keep a stable, conventional order: p, px, py, pt, pr, pb, pl.
  const rank = (c: string) => ["x", "y", "t", "r", "b", "l"].indexOf(c.replace(/^-/, "")[1] ?? "");
  return out.sort((a, b2) => rank(a) - rank(b2));
}

const BOX_KEYS = new Set<StyleKey>(
  (["margin", "padding"] as const).flatMap((b) => SIDES.map((s) => `${b}${s}` as StyleKey)),
);

/** Convert a style dictionary to Tailwind classes (without variant prefix). */
export function styleToClasses(style: Style): string[] {
  const out: string[] = [];
  let boxDone = false;
  for (const key of STYLE_KEYS) {
    const value = style[key];
    if (BOX_KEYS.has(key)) {
      if (!boxDone) {
        out.push(...boxClasses(style, "margin"), ...boxClasses(style, "padding"));
        boxDone = true;
      }
      continue;
    }
    if (value === undefined || value === "") continue;
    out.push(valueToClass(key, value));
  }
  return out;
}

// ======================================================================= class -> value

function parseSpacing(rest: string, negative: boolean, keywords: string[] = [], fractions = false): string | null {
  if (keywords.includes(rest)) return negative ? null : rest;
  if (fractions && FRACTION_RE.test(rest)) return negative ? null : rest;
  const arbitrary = decodeArbitrary(rest);
  const px = arbitrary ?? spacingTokenToPx(rest) ?? (rest === "0" ? "0px" : null);
  if (px === null) return null;
  return negative ? negate(px) : px;
}

function parseSize(rest: string): string | null {
  if (rest in SIZE_KEYWORDS || rest in TW_THEME.container || FRACTION_RE.test(rest)) return rest;
  return parseSpacing(rest, false);
}

function parseColor(rest: string, ctx: ThemeContext): string | null {
  const arbitrary = decodeArbitrary(rest);
  if (arbitrary !== null) return isColorLiteral(arbitrary) ? arbitrary : null;
  return isKnownColorToken(rest, ctx) ? rest : null;
}

function parseBorderWidth(rest: string): string | null {
  if (/^\d+$/.test(rest)) return `${rest}px`;
  const a = decodeArbitrary(rest);
  return a !== null && isLengthLiteral(a) ? a : null;
}

type Matcher = (rest: string, negative: boolean, ctx: ThemeContext) => Pair[] | null;

const one = (key: StyleKey, value: string | null): Pair[] | null => (value === null ? null : [[key, value]]);
const boxMatcher = (keys: StyleKey[], allowAuto: boolean): Matcher => (rest, neg) => {
  const v = parseSpacing(rest, neg, allowAuto ? ["auto"] : []);
  return v === null ? null : keys.map((k) => [k, v] as Pair);
};

/** Ordered: longer / more specific prefixes first. */
const MATCHERS: [string, Matcher][] = [
  ["bg-linear-", () => null], // handled as enum; any other form is preserved
  ["min-w-", (r) => one("minWidth", parseSize(r))],
  ["max-w-", (r) => one("maxWidth", parseSize(r))],
  ["min-h-", (r) => one("minHeight", parseSize(r))],
  ["max-h-", (r) => one("maxHeight", parseSize(r))],
  ["grid-cols-", (r) => one("gridTemplateColumns", /^\d+$|^none$|^subgrid$/.test(r) ? r : decodeArbitrary(r))],
  ["col-span-", (r) => one("gridColumn", /^\d+$|^full$/.test(r) ? r : decodeArbitrary(r))],
  ["translate-y-", (r, n) => one("translateY", parseSpacing(r, n, ["full"], true))],
  ["border-t-", (r) => one("borderTopWidth", parseBorderWidth(r))],
  ["border-b-", (r) => one("borderBottomWidth", parseBorderWidth(r))],
  ["tracking-", (r, n) => one("letterSpacing", n ? null : r in TW_THEME.tracking ? r : decodeArbitrary(r))],
  ["leading-", (r) => {
    if (r in LEADING_TOKENS) return one("lineHeight", r);
    const a = decodeArbitrary(r);
    if (a !== null) return one("lineHeight", a);
    return one("lineHeight", spacingTokenToPx(r));
  }],
  ["rounded-", (r) => one("borderRadius", r in TW_THEME.radius || r === "none" || r === "full" ? r : decodeArbitrary(r))],
  ["shadow-", (r, n, ctx) => {
    if (r in TW_THEME.shadow || r === "none") return one("boxShadow", r);
    const a = decodeArbitrary(r);
    if (a !== null && !isColorLiteral(a)) return one("boxShadow", a);
    void ctx;
    return null; // shadow colors are preserved, not edited visually
  }],
  ["opacity-", (r) => one("opacity", /^\d{1,3}$/.test(r) && Number(r) <= 100 ? r : decodeArbitrary(r))],
  ["duration-", (r) => one("duration", /^\d+$/.test(r) ? r : null)],
  ["scale-", (r, n) => (n ? null : one("scale", /^\d+$/.test(r) ? r : decodeArbitrary(r)))],
  ["order-", (r) => one("order", /^(first|last|none|\d+)$/.test(r) ? r : decodeArbitrary(r))],
  ["aspect-", (r) => one("aspectRatio", decodeArbitrary(r))],
  ["font-", (r, _n, ctx) => {
    if (r in TW_THEME.fontWeight) return one("fontWeight", r);
    const a = decodeArbitrary(r);
    if (a !== null) return /^\d{3}$/.test(a) ? one("fontWeight", a) : one("fontFamily", a);
    return r in ctx.fonts ? one("fontFamily", r) : null;
  }],
  ["text-", (r, _n, ctx) => {
    if (r in TW_THEME.fontSize) return one("fontSize", r);
    const a = decodeArbitrary(r);
    if (a !== null) {
      if (a.startsWith("length:")) return one("fontSize", a.slice(7));
      if (isLengthLiteral(a)) return one("fontSize", a);
      return isColorLiteral(a) ? one("color", a) : null;
    }
    return one("color", parseColor(r, ctx));
  }],
  ["bg-", (r, _n, ctx) => one("backgroundColor", parseColor(r, ctx))],
  ["border-", (r, _n, ctx) => {
    const w = parseBorderWidth(r);
    if (w !== null) return one("borderWidth", w);
    return one("borderColor", parseColor(r, ctx));
  }],
  ["from-", (r, _n, ctx) => one("gradientFrom", parseColor(r, ctx))],
  ["to-", (r, _n, ctx) => one("gradientTo", parseColor(r, ctx))],
  ["gap-", (r, n) => (n ? null : one("gap", parseSpacing(r, false)))],
  ["top-", (r, n) => one("top", parseSpacing(r, n, ["auto", "full"], true))],
  ["right-", (r, n) => one("right", parseSpacing(r, n, ["auto", "full"], true))],
  ["bottom-", (r, n) => one("bottom", parseSpacing(r, n, ["auto", "full"], true))],
  ["left-", (r, n) => one("left", parseSpacing(r, n, ["auto", "full"], true))],
  ["z-", (r, n) => {
    if (n) return /^(10|20|30|40|50)$/.test(r) ? one("zIndex", `-${r}`) : null;
    if (Z_TOKENS.has(r)) return one("zIndex", r);
    const a = decodeArbitrary(r);
    return one("zIndex", a !== null && /^-?\d+$/.test(a) ? a : null);
  }],
  ["w-", (r) => one("width", parseSize(r))],
  ["h-", (r) => one("height", parseSize(r))],
  ["mx-", boxMatcher(["marginLeft", "marginRight"], true)],
  ["my-", boxMatcher(["marginTop", "marginBottom"], true)],
  ["mt-", boxMatcher(["marginTop"], true)],
  ["mr-", boxMatcher(["marginRight"], true)],
  ["mb-", boxMatcher(["marginBottom"], true)],
  ["ml-", boxMatcher(["marginLeft"], true)],
  ["m-", boxMatcher(["marginTop", "marginRight", "marginBottom", "marginLeft"], true)],
  ["px-", boxMatcher(["paddingLeft", "paddingRight"], false)],
  ["py-", boxMatcher(["paddingTop", "paddingBottom"], false)],
  ["pt-", boxMatcher(["paddingTop"], false)],
  ["pr-", boxMatcher(["paddingRight"], false)],
  ["pb-", boxMatcher(["paddingBottom"], false)],
  ["pl-", boxMatcher(["paddingLeft"], false)],
  ["p-", boxMatcher(["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"], false)],
];

const NEGATABLE = new Set(["m-", "mx-", "my-", "mt-", "mr-", "mb-", "ml-", "top-", "right-", "bottom-", "left-", "translate-y-", "z-"]);

/** Parse one utility class (no variant). Returns null when the class is not visually editable. */
export function parseClass(cls: string, ctx: ThemeContext): Pair[] | null {
  const enumHit = CLASS_TO_ENUM.get(cls);
  if (enumHit) return [enumHit];
  const negative = cls.startsWith("-");
  const body = negative ? cls.slice(1) : cls;
  for (const [prefix, matcher] of MATCHERS) {
    if (!body.startsWith(prefix)) continue;
    if (negative && !NEGATABLE.has(prefix)) return null;
    const rest = body.slice(prefix.length);
    if (!rest) return null;
    const result = matcher(rest, negative, ctx);
    if (result) return result;
    // A more specific prefix matched but the value was not understood:
    // fall through so e.g. "border-red-500" can still reach the color matcher.
  }
  return null;
}

// ======================================================================= value -> css

type CssDecls = Record<string, string>;

function sizeCss(value: string, axis: "w" | "h"): string {
  const kw = SIZE_KEYWORDS[value];
  if (kw) return kw[axis];
  const container = (TW_THEME.container as Record<string, string>)[value];
  if (container) return container;
  if (FRACTION_RE.test(value)) return `calc(${value} * 100%)`;
  return value;
}

/**
 * Convert a resolved style to React inline style declarations for the canvas.
 * Mirrors what Tailwind generates for the same classes.
 */
export function styleToCss(style: Style, ctx: ThemeContext): CssDecls {
  const css: CssDecls = {};
  const color = (v: string | undefined) => (v === undefined ? undefined : resolveColor(v, ctx));
  for (const key of STYLE_KEYS) {
    const v = style[key];
    if (v === undefined) continue;
    switch (key) {
      case "width": case "minWidth": case "maxWidth":
        css[key] = sizeCss(v, "w"); break;
      case "height": case "minHeight": case "maxHeight":
        css[key] = sizeCss(v, "h"); break;
      case "top": case "right": case "bottom": case "left":
        css[key] = v === "full" ? "100%" : FRACTION_RE.test(v) ? `calc(${v} * 100%)` : v; break;
      case "flex":
        css.flex = { "1": "1 1 0%", auto: "1 1 auto", initial: "0 1 auto", none: "none" }[v] ?? v; break;
      case "gridTemplateColumns":
        css.gridTemplateColumns = /^\d+$/.test(v) ? `repeat(${v}, minmax(0, 1fr))` : v; break;
      case "gridColumn":
        css.gridColumn = v === "full" ? "1 / -1" : /^\d+$/.test(v) ? `span ${v} / span ${v}` : v; break;
      case "zIndex": case "order":
        css[key] = v === "first" ? "-9999" : v === "last" ? "9999" : v === "none" ? "0" : v; break;
      case "aspectRatio":
        css.aspectRatio = v === "square" ? "1 / 1" : v === "video" ? "16 / 9" : v; break;
      case "fontSize": {
        const token = (TW_THEME.fontSize as Record<string, { size: string; lineHeight: string }>)[v];
        css.fontSize = token ? token.size : v;
        if (token && style.lineHeight === undefined) css.lineHeight = token.lineHeight;
        break;
      }
      case "fontWeight":
        css.fontWeight = (TW_THEME.fontWeight as Record<string, string>)[v] ?? v; break;
      case "fontFamily":
        css.fontFamily = ctx.fonts[v] ?? v; break;
      case "lineHeight":
        css.lineHeight = LEADING_TOKENS[v] ?? v; break;
      case "letterSpacing":
        css.letterSpacing = (TW_THEME.tracking as Record<string, string>)[v] ?? v; break;
      case "textDecoration":
        css.textDecorationLine = v; break;
      case "color": case "backgroundColor": case "borderColor": {
        const c = color(v);
        if (c) css[key] = c;
        break;
      }
      case "gradientDirection": {
        const dir = { t: "top", tr: "top right", r: "right", br: "bottom right", b: "bottom", bl: "bottom left", l: "left", tl: "top left" }[v.replace("to-", "")];
        if (dir) css.backgroundImage = `linear-gradient(to ${dir}, ${color(style.gradientFrom) ?? "transparent"}, ${color(style.gradientTo) ?? "transparent"})`;
        break;
      }
      case "gradientFrom": case "gradientTo":
        break; // consumed by gradientDirection
      case "opacity":
        css.opacity = /^\d+$/.test(v) ? String(Number(v) / 100) : v; break;
      case "borderWidth": case "borderTopWidth": case "borderBottomWidth":
        css[key] = v;
        if (!style.borderStyle) css.borderStyle = "solid";
        if (!style.borderColor) css.borderColor = "currentColor";
        break;
      case "borderRadius":
        css.borderRadius = v === "none" ? "0" : v === "full" ? "9999px" : (TW_THEME.radius as Record<string, string>)[v] ?? v; break;
      case "boxShadow":
        css.boxShadow = v === "none" ? "none" : (TW_THEME.shadow as Record<string, string>)[v] ?? v; break;
      case "scale":
        css.scale = /^\d+$/.test(v) ? String(Number(v) / 100) : v; break;
      case "translateY":
        css.translate = `0 ${v === "full" ? "100%" : FRACTION_RE.test(v) ? `calc(${v} * 100%)` : v}`; break;
      case "transition": {
        const props: Record<string, string> = {
          default: "color, background-color, border-color, text-decoration-color, fill, stroke, opacity, box-shadow, transform, translate, scale, rotate, filter",
          all: "all", colors: "color, background-color, border-color, text-decoration-color, fill, stroke",
          opacity: "opacity", shadow: "box-shadow", transform: "transform, translate, scale, rotate", none: "none",
        };
        css.transitionProperty = props[v] ?? v;
        css.transitionDuration = style.duration ? `${style.duration}ms` : "150ms";
        css.transitionTimingFunction =
          style.ease === "linear" ? "linear" : (TW_THEME.ease as Record<string, string>)[style.ease ?? "in-out"] ?? "ease";
        break;
      }
      case "duration": case "ease":
        break; // consumed by transition
      case "cursor":
        css.cursor = v; break;
      case "display":
        css.display = v; break;
      default:
        css[key] = v;
    }
  }
  return css;
}
