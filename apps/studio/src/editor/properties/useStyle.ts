"use client";
import { resolveStyle, setStyle, zStyleValue, type SFNode, type StyleKey } from "@studioflow/core";
import { currentPage, styleTargetOf, useEditor } from "../store";

export interface StyleField {
  /** Value defined at the current target (breakpoint / hover), common to all selected nodes. */
  value: string | undefined;
  /** Effective value shown as placeholder when nothing is set at this target. */
  inherited: string | undefined;
  mixed: boolean;
  indicator: "set" | "inherited" | null;
  set: (v: string | undefined) => void;
}

function targetValue(node: SFNode, key: StyleKey, target: ReturnType<typeof styleTargetOf>): string | undefined {
  if (target.kind === "base") return node.style[key];
  if (target.kind === "hover") return node.hover[key];
  return node.responsive[target.id]?.[key];
}

export function useStyleField(key: StyleKey): StyleField {
  const page = useEditor((s) => currentPage(s));
  const selection = useEditor((s) => s.selection);
  const viewportId = useEditor((s) => s.viewportId);
  const styleState = useEditor((s) => s.styleState);
  const width = useEditor((s) => s.viewportWidth);
  const bps = useEditor((s) => s.project?.breakpoints ?? []);
  const target = styleTargetOf({ viewportId, styleState });
  const nodes = selection.map((id) => page?.nodes[id]).filter((n): n is SFNode => !!n);
  const values = nodes.map((n) => targetValue(n, key, target));
  const mixed = new Set(values).size > 1;
  const value = mixed ? undefined : values[0];
  const effective = nodes[0] ? resolveStyle(nodes[0], width, bps)[key] : undefined;
  const inherited = mixed ? "Mixed" : value === undefined ? effective : undefined;
  const indicator = value !== undefined ? "set" : target.kind !== "base" && effective !== undefined ? "inherited" : null;
  return {
    value, inherited, mixed, indicator,
    set: (v) => {
      const ids = useEditor.getState().selection;
      if (v !== undefined && !zStyleValue.safeParse(v).success) {
        useEditor.getState().notify("Invalid value", "error");
        return;
      }
      useEditor.getState().commit(`Set ${key}`, (_p, pg) => ids.forEach((id) => setStyle(pg, id, target, key, v)), {
        coalesce: `style:${key}:${ids.join(",")}`,
      });
    },
  };
}

const LENGTH_KEYS = new Set<StyleKey>([
  "width", "height", "minWidth", "maxWidth", "minHeight", "maxHeight", "top", "right", "bottom", "left", "gap",
  "marginTop", "marginRight", "marginBottom", "marginLeft", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  "fontSize", "borderWidth", "borderTopWidth", "borderBottomWidth", "translateY",
]);

/** "16" -> "16px" for length properties. */
export function normalizeFor(key: StyleKey) {
  return (v: string) => (LENGTH_KEYS.has(key) && /^-?\d+(\.\d+)?$/.test(v) ? `${v}px` : v);
}
