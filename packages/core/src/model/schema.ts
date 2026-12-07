import { z } from "zod";

/** Current version of the persisted document format. Bump + add a migration on change. */
export const SCHEMA_VERSION = 1;

export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const zId = z.string().regex(ID_RE, "invalid id");

export const STYLE_KEYS = [
  // layout
  "display", "flexDirection", "flexWrap", "justifyContent", "alignItems", "flex",
  "gridTemplateColumns", "gridColumn", "gap", "position", "top", "right", "bottom", "left",
  "zIndex", "overflow", "order",
  // size
  "width", "height", "minWidth", "maxWidth", "minHeight", "maxHeight", "aspectRatio", "objectFit",
  // spacing
  "marginTop", "marginRight", "marginBottom", "marginLeft",
  "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  // typography
  "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textAlign",
  "textTransform", "textDecoration", "fontStyle", "color",
  // background
  "backgroundColor", "gradientDirection", "gradientFrom", "gradientTo", "opacity",
  // border
  "borderWidth", "borderTopWidth", "borderBottomWidth", "borderStyle", "borderColor",
  "borderRadius", "boxShadow",
  // effects / interaction
  "scale", "translateY", "transition", "duration", "ease", "cursor",
] as const;

export type StyleKey = (typeof STYLE_KEYS)[number];

/**
 * Values never contain characters that could escape a class name or a CSS
 * declaration. Spaces are allowed (fonts, shadows) and encoded as `_` in classes.
 */
export const zStyleValue = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[^;{}<>"`\\]*$/, "forbidden character in style value");

export const zStyle = z.partialRecord(z.enum(STYLE_KEYS), zStyleValue);
export type Style = Partial<Record<StyleKey, string>>;

export const NODE_TYPES = [
  "container", "heading", "text", "button", "link", "image", "video", "icon",
  "divider", "spacer", "form", "input", "textarea", "label",
] as const;
export type NodeType = (typeof NODE_TYPES)[number];

export const CONTAINER_TAGS = [
  "div", "section", "header", "footer", "nav", "main", "article", "aside", "ul", "ol", "li", "figure",
] as const;
export const TEXT_TAGS = ["p", "span", "div", "blockquote", "li", "small", "strong", "em", "figcaption"] as const;

export const ANIMATION_PRESETS = [
  "fade-in", "fade-out", "slide-up", "slide-down", "slide-left", "slide-right", "scale-in",
] as const;
export const zAnimation = z.object({
  preset: z.enum(ANIMATION_PRESETS),
  trigger: z.enum(["load", "scroll"]),
  duration: z.number().int().min(50).max(10000),
  delay: z.number().int().min(0).max(10000),
  easing: z.enum(["linear", "ease-in", "ease-out", "ease-in-out"]),
});
export type Animation = z.infer<typeof zAnimation>;

/** Characters allowed in a preserved (non-visual) Tailwind class. */
export const CLASS_RE = /^[A-Za-z0-9_\-:/.[\]()%#,!@&*+='>~]+$/;

export const zNode = z.object({
  id: zId,
  type: z.enum(NODE_TYPES),
  tag: z.string().regex(/^[a-z][a-z0-9]*$/).optional(),
  name: z.string().max(80).optional(),
  props: z.record(z.string().regex(/^[a-zA-Z]+$/), z.string().max(5000)),
  style: zStyle,
  responsive: z.record(zId, zStyle),
  hover: zStyle,
  animation: zAnimation.optional(),
  extraClasses: z.array(z.string().max(200).regex(CLASS_RE)),
  children: z.array(zId),
  editor: z.object({ hidden: z.boolean().optional(), locked: z.boolean().optional() }),
});
export type SFNode = z.infer<typeof zNode>;

export const zSeo = z.object({
  title: z.string().max(200),
  description: z.string().max(500),
  ogTitle: z.string().max(200).optional(),
  ogDescription: z.string().max(500).optional(),
  ogImage: z.string().max(500).optional(),
});
export type Seo = z.infer<typeof zSeo>;

/** "/" or "/about" or "/blog/first-post": lowercase url-safe segments. */
export const PATH_RE = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/;

export const zPage = z.object({
  id: zId,
  name: z.string().min(1).max(80),
  path: z.string().regex(PATH_RE, "invalid route path"),
  isHome: z.boolean(),
  seo: zSeo,
  rootId: zId,
  nodes: z.record(zId, zNode),
  /** User code that is outside the visual sync scope. Preserved verbatim and used on export. */
  codeOverride: z.object({ code: z.string().max(500_000), reason: z.string() }).optional(),
});
export type Page = z.infer<typeof zPage>;

export const zBreakpoint = z.object({
  id: zId,
  label: z.string().min(1).max(40),
  /** Styles apply when viewport width is strictly below this value (px). */
  below: z.number().int().min(200).max(4000),
  /** Width used by the editor when previewing this breakpoint. */
  previewWidth: z.number().int().min(200).max(4000),
});
export type Breakpoint = z.infer<typeof zBreakpoint>;

export const TOKEN_NAME_RE = /^[a-z][a-z0-9-]{0,39}$/;
export const zTokens = z.object({
  colors: z.record(z.string().regex(TOKEN_NAME_RE), zStyleValue),
  fonts: z.record(z.string().regex(TOKEN_NAME_RE), zStyleValue),
});
export type Tokens = z.infer<typeof zTokens>;

export const ASSET_KINDS = ["image", "font", "video", "file"] as const;
export const zAsset = z.object({
  id: zId,
  name: z.string().min(1).max(120),
  folder: z.string().max(120).regex(/^[\w -]*$/),
  /** Stable, unique storage file name. Public URL in exports: /assets/<fileName>. */
  fileName: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,120}\.(png|jpe?g|webp|gif|svg|avif|woff2?|ttf|otf|mp4|webm|pdf)$/),
  mime: z.string().max(100),
  size: z.number().int().nonnegative(),
  kind: z.enum(ASSET_KINDS),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  createdAt: z.string(),
});
export type Asset = z.infer<typeof zAsset>;

export const zCustomComponent = z.object({
  id: zId,
  name: z.string().min(1).max(80),
  category: z.string().max(40),
  rootId: zId,
  nodes: z.record(zId, zNode),
  createdAt: z.string(),
});
export type CustomComponent = z.infer<typeof zCustomComponent>;

export const zProject = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: zId,
  name: z.string().min(1).max(120),
  createdAt: z.string(),
  updatedAt: z.string(),
  breakpoints: z.array(zBreakpoint).max(8),
  tokens: zTokens,
  assets: z.array(zAsset),
  components: z.array(zCustomComponent),
  pages: z.array(zPage).min(1).max(100),
  settings: z.object({ lang: z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/) }),
});
export type Project = z.infer<typeof zProject>;
