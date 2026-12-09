import type { SFNode } from "../model/schema";

/** HTML tag used for a node in generated code and in the canvas. */
export function elementTag(node: SFNode): string {
  switch (node.type) {
    case "container": return node.tag ?? "div";
    case "heading": return /^h[1-6]$/.test(node.tag ?? "") ? node.tag! : "h2";
    case "text": return node.tag ?? "p";
    case "button": return "button";
    case "link": return "a";
    case "image": return "img";
    case "video": return "video";
    case "icon": return node.props.icon ?? "Star";
    case "divider": return "hr";
    case "spacer": return "div";
    case "form": return "form";
    case "input": return "input";
    case "textarea": return "textarea";
    case "label": return "label";
  }
}

export const VOID_TYPES = new Set<SFNode["type"]>(["image", "video", "icon", "divider", "spacer", "input", "textarea"]);
export const TEXT_TYPES = new Set<SFNode["type"]>(["heading", "text", "label"]);
/** Types that render `props.text` when defined, children otherwise. */
export const TEXT_OR_CHILDREN_TYPES = new Set<SFNode["type"]>(["button", "link"]);
export const BOOLEAN_VIDEO_PROPS = ["controls", "autoPlay", "muted", "loop", "playsInline"] as const;

export interface AttrSpec {
  /** prop key in the model */
  prop: string;
  /** JSX attribute name */
  attr: string;
  kind: "string" | "url" | "boolean" | "number";
}

/** Attributes emitted / accepted per node type. Anything else is outside the visual scope. */
export const ATTRS: Partial<Record<SFNode["type"], AttrSpec[]>> = {
  link: [{ prop: "href", attr: "href", kind: "url" }, { prop: "target", attr: "target", kind: "string" }],
  image: [
    { prop: "src", attr: "src", kind: "url" }, { prop: "alt", attr: "alt", kind: "string" },
    { prop: "loading", attr: "loading", kind: "string" },
  ],
  video: [
    { prop: "src", attr: "src", kind: "url" }, { prop: "poster", attr: "poster", kind: "url" },
    ...BOOLEAN_VIDEO_PROPS.map((p) => ({ prop: p, attr: p, kind: "boolean" as const })),
  ],
  button: [{ prop: "buttonType", attr: "type", kind: "string" }],
  form: [{ prop: "action", attr: "action", kind: "url" }, { prop: "method", attr: "method", kind: "string" }],
  input: [
    { prop: "inputType", attr: "type", kind: "string" }, { prop: "name", attr: "name", kind: "string" },
    { prop: "placeholder", attr: "placeholder", kind: "string" }, { prop: "required", attr: "required", kind: "boolean" },
  ],
  textarea: [
    { prop: "name", attr: "name", kind: "string" }, { prop: "placeholder", attr: "placeholder", kind: "string" },
    { prop: "rows", attr: "rows", kind: "number" },
  ],
  label: [{ prop: "htmlFor", attr: "htmlFor", kind: "string" }],
};

/** Shared attributes accepted on every element. */
export const COMMON_ATTRS: AttrSpec[] = [
  { prop: "elementId", attr: "id", kind: "string" },
  { prop: "title", attr: "title", kind: "string" },
  { prop: "role", attr: "role", kind: "string" },
  { prop: "ariaLabel", attr: "aria-label", kind: "string" },
  // Click interactions (model/interactions.ts): hidden at load, action and target element id.
  { prop: "hidden", attr: "hidden", kind: "boolean" },
  { prop: "clickAction", attr: "data-sf-action", kind: "string" },
  { prop: "clickTarget", attr: "data-sf-target", kind: "string" },
  // 3D scenes (model/scene3d.ts): shape, colour, .glb model and spin speed.
  { prop: "sceneShape", attr: "data-sf-3d", kind: "string" },
  { prop: "sceneColor", attr: "data-sf-3d-color", kind: "string" },
  { prop: "sceneModel", attr: "data-sf-3d-model", kind: "url" },
  { prop: "sceneSpin", attr: "data-sf-3d-spin", kind: "string" },
];
