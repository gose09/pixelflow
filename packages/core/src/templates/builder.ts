import { createNode } from "../model/factory";
import type { Animation, NodeType, SFNode, Style } from "../model/schema";
import type { Fragment } from "../model/operations";

export interface Spec {
  type: NodeType;
  tag?: string;
  name?: string;
  text?: string;
  props?: Record<string, string>;
  s?: Style;
  /** Tablet override (< 1024px). */
  t?: Style;
  /** Mobile override (< 768px). */
  m?: Style;
  hover?: Style;
  anim?: Animation;
  children?: Spec[];
}

/** Build a fragment from a nested spec (ids are fresh on every call). */
export function build(spec: Spec): Fragment {
  const nodes: Record<string, SFNode> = {};
  const walk = (s: Spec): string => {
    const responsive: Record<string, Style> = {};
    if (s.t) responsive.tablet = s.t;
    if (s.m) responsive.mobile = s.m;
    const node = createNode(s.type, {
      ...(s.tag ? { tag: s.tag } : {}),
      ...(s.name ? { name: s.name } : {}),
      props: { ...(s.props ?? {}), ...(s.text !== undefined ? { text: s.text } : {}) },
      style: s.s ?? {},
      responsive,
      hover: s.hover ?? {},
      ...(s.anim ? { animation: s.anim } : {}),
    });
    node.children = (s.children ?? []).map(walk);
    nodes[node.id] = node;
    return node.id;
  };
  const rootId = walk(spec);
  return { rootId, nodes };
}

// ---------------------------------------------------------------- shorthands

export const px = (x: string, y?: string): Style => ({
  paddingLeft: x, paddingRight: x, ...(y ? { paddingTop: y, paddingBottom: y } : {}),
});
export const py = (y: string): Style => ({ paddingTop: y, paddingBottom: y });
export const pad = (v: string): Style => ({ paddingTop: v, paddingRight: v, paddingBottom: v, paddingLeft: v });
export const mxAuto: Style = { marginLeft: "auto", marginRight: "auto" };
export const flexRow = (gap: string, extra: Style = {}): Style => ({ display: "flex", alignItems: "center", gap, ...extra });
export const flexCol = (gap: string, extra: Style = {}): Style => ({ display: "flex", flexDirection: "column", gap, ...extra });
export const grid = (cols: string, gap: string): Style => ({ display: "grid", gridTemplateColumns: cols, gap });

export const fadeUp = (delay = 0): Animation => ({ preset: "slide-up", trigger: "scroll", duration: 600, delay, easing: "ease-out" });

export const section = (name: string, s: Style, children: Spec[], extra: Partial<Spec> = {}): Spec => ({
  type: "container", tag: "section", name, s: { ...py("96px"), ...px("24px"), ...s }, m: { ...py("64px"), ...(extra.m ?? {}) }, children, ...extra,
});
export const inner = (children: Spec[], s: Style = {}): Spec => ({
  type: "container", s: { width: "full", maxWidth: "6xl", ...mxAuto, ...s }, children,
});
export const heading = (text: string, level: 1 | 2 | 3 | 4, s: Style = {}, m?: Style): Spec => ({
  type: "heading", tag: `h${level}`, text, s, ...(m ? { m } : {}),
});
export const paragraph = (text: string, s: Style = {}): Spec => ({ type: "text", tag: "p", text, s });
export const primaryButton = (text: string, s: Style = {}): Spec => ({
  type: "link", text, props: { href: "#" },
  s: { display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: "lg", backgroundColor: "primary", color: "primary-foreground", ...px("20px", "12px"), fontSize: "sm", fontWeight: "semibold", transition: "colors", cursor: "pointer", ...s },
  hover: { opacity: "90" },
});
export const secondaryButton = (text: string, s: Style = {}): Spec => ({
  type: "link", text, props: { href: "#" },
  s: { display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: "lg", borderWidth: "1px", borderColor: "zinc-300", backgroundColor: "white", color: "zinc-900", ...px("20px", "12px"), fontSize: "sm", fontWeight: "semibold", transition: "colors", ...s },
  hover: { backgroundColor: "zinc-100" },
});
export const icon = (name: string, s: Style = {}): Spec => ({ type: "icon", props: { icon: name }, s: { width: "20px", height: "20px", ...s } });
export const image = (alt: string, s: Style = {}): Spec => ({
  type: "image", props: { src: "/assets/placeholder.svg", alt }, s: { width: "full", objectFit: "cover", ...s },
});
