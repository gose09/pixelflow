import { TW_THEME } from "./theme.generated";
import type { Tokens } from "../model/schema";

/**
 * Theme context: the Tailwind default theme merged with the project's design
 * tokens. Used to validate tokens when parsing and to resolve them to CSS for
 * the canvas.
 */
export interface ThemeContext {
  colors: Record<string, string>;
  fonts: Record<string, string>;
}

const SPECIAL_COLORS: Record<string, string> = {
  transparent: "transparent",
  current: "currentColor",
  inherit: "inherit",
};

export function createThemeContext(tokens?: Tokens): ThemeContext {
  return {
    colors: { ...TW_THEME.colors, ...SPECIAL_COLORS, ...(tokens?.colors ?? {}) },
    fonts: { ...TW_THEME.fonts, ...(tokens?.fonts ?? {}) },
  };
}

export const DEFAULT_THEME_CONTEXT = createThemeContext();

// ------------------------------------------------------------ arbitrary values

/** Tailwind arbitrary values use `_` for spaces. */
export function encodeArbitrary(value: string): string {
  return `[${value.trim().replace(/\s+/g, "_")}]`;
}

export function decodeArbitrary(raw: string): string | null {
  if (!raw.startsWith("[") || !raw.endsWith("]")) return null;
  const inner = raw.slice(1, -1);
  if (!inner || /[;{}<>"`\\]/.test(inner)) return null;
  return inner.replace(/_/g, " ");
}

const COLOR_LITERAL_RE = /^(#[0-9a-fA-F]{3,8}|(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color|color-mix)\(.*\)|var\(--color-[\w-]+\))$/;
export function isColorLiteral(v: string): boolean {
  return COLOR_LITERAL_RE.test(v.trim());
}

const LENGTH_RE = /^-?(\d+\.?\d*|\.\d+)(px|rem|em|%|vh|vw|svh|dvh|lvh|ch|ex|fr|vmin|vmax)?$/;
export function isLengthLiteral(v: string): boolean {
  return LENGTH_RE.test(v.trim()) || /^(calc|min|max|clamp)\(.*\)$/.test(v.trim());
}

// ------------------------------------------------------------ spacing scale

/** "16px" -> "4", "2px" -> "0.5", "1px" -> "px", "0px" -> "0". Null when off-scale. */
export function pxToSpacingToken(value: string): string | null {
  const v = value.trim();
  if (v === "0" || v === "0px") return "0";
  if (v === "1px") return "px";
  const m = /^(\d+(?:\.\d+)?)px$/.exec(v);
  if (!m) return null;
  const units = Number(m[1]) / 4;
  // Tailwind v4 accepts any multiple of 0.25 on the spacing scale; we only
  // emit integer and .5 steps to keep generated code idiomatic.
  return Number.isInteger(units * 2) ? String(units) : null;
}

/** "4" -> "16px", "0.5" -> "2px", "px" -> "1px". Null when not a scale token. */
export function spacingTokenToPx(token: string): string | null {
  if (token === "px") return "1px";
  if (!/^\d+(\.\d+)?$/.test(token)) return null;
  const units = Number(token);
  if (!Number.isInteger(units * 4)) return null;
  return `${units * 4}px`;
}

export function negate(value: string): string {
  const v = value.trim();
  if (v.startsWith("-")) return v.slice(1);
  if (v === "0" || v === "0px") return v;
  return isLengthLiteral(v) && !/^(calc|min|max|clamp)\(/.test(v) ? `-${v}` : `calc(${v} * -1)`;
}

// ------------------------------------------------------------ colors

/** Resolve a color value (token, token/opacity, or literal) to CSS. */
export function resolveColor(value: string, ctx: ThemeContext): string | undefined {
  const v = value.trim();
  if (isColorLiteral(v)) return v;
  const [name, alpha] = v.split("/");
  const base = name ? ctx.colors[name] : undefined;
  if (!base) return undefined;
  if (alpha === undefined) return base;
  if (!/^\d{1,3}$/.test(alpha)) return undefined;
  return `color-mix(in oklab, ${base} ${alpha}%, transparent)`;
}

export function isKnownColorToken(value: string, ctx: ThemeContext): boolean {
  const [name, alpha] = value.split("/");
  if (!name || !(name in ctx.colors)) return false;
  return alpha === undefined || /^\d{1,3}$/.test(alpha);
}
