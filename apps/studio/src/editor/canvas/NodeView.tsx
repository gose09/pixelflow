"use client";
/**
 * Renders a document node as a real HTML element with the inline styles the
 * equivalent Tailwind classes produce at the current viewport width.
 */
import { TEXT_OR_CHILDREN_TYPES, TEXT_TYPES, elementTag, isSceneShape, resolveStyle, sanitizeUrl, styleToCss, type SFNode } from "@studioflow/core";
import { createElement, memo, useEffect, useRef, type CSSProperties } from "react";
import { SITE_ICONS } from "../site-icons";
import { SceneCanvas } from "./SceneCanvas";
import { assetUrl, currentPage, themeOf, useEditor } from "../store";

export const NodeView = memo(function NodeView({ id }: { id: string }) {
  const node = useEditor((s) => currentPage(s)?.nodes[id]);
  const width = useEditor((s) => s.viewportWidth);
  const project = useEditor((s) => s.project);
  const editing = useEditor((s) => s.editingTextId === id);
  if (!node || !project || node.editor.hidden) return null;

  const css = styleToCss(resolveStyle(node, width, project.breakpoints), themeOf(project)) as CSSProperties;
  const isEmptyContainer = (node.type === "container" || node.type === "form") && node.children.length === 0;
  const style: CSSProperties = { ...css };
  if (isEmptyContainer && !css.height && !css.minHeight) {
    // Editor-only affordance so empty containers stay visible and droppable.
    style.minHeight = 56;
    style.outline = "1px dashed rgb(123 108 255 / 0.45)";
    style.outlineOffset = -1;
  }
  if (node.props.hidden === "true") {
    // Hidden at load in the site: kept visible on the canvas so it can be edited.
    style.outline = "1.5px dashed rgb(245 158 11 / 0.8)";
    style.outlineOffset = -1;
  }
  const scene = isSceneShape(node.props.sceneShape);
  if (scene && !css.position) style.position = "relative";
  const common = { "data-sf-id": id, "data-sf-type": node.type, style } as Record<string, unknown>;
  const tag = elementTag(node);

  switch (node.type) {
    case "image":
      return createElement("img", { ...common, src: assetUrl(project.id, sanitizeUrl(node.props.src)), alt: node.props.alt ?? "", draggable: false });
    case "video":
      return createElement("video", {
        ...common, src: node.props.src ? assetUrl(project.id, sanitizeUrl(node.props.src)) : undefined,
        poster: node.props.poster ? assetUrl(project.id, sanitizeUrl(node.props.poster)) : undefined,
        controls: node.props.controls === "true", muted: true, playsInline: true,
        style: { ...style, minHeight: node.props.src ? undefined : 120 },
      });
    case "icon": {
      const Icon = SITE_ICONS[node.props.icon ?? ""] ?? SITE_ICONS.Star!;
      return <Icon {...(common as object)} aria-hidden />;
    }
    case "divider":
      return createElement("hr", common);
    case "spacer":
      return createElement("div", { ...common, "aria-hidden": true });
    case "input":
      return createElement("input", { ...common, type: node.props.inputType ?? "text", placeholder: node.props.placeholder, readOnly: true, tabIndex: -1 });
    case "textarea":
      return createElement("textarea", { ...common, placeholder: node.props.placeholder, rows: Number(node.props.rows) || undefined, readOnly: true, tabIndex: -1 });
  }

  const hasText = TEXT_TYPES.has(node.type) || (TEXT_OR_CHILDREN_TYPES.has(node.type) && node.props.text !== undefined);
  if (hasText) {
    if (editing) return <EditableText node={node} tag={tag} common={common} />;
    return createElement(tag, { ...common, ...(node.type === "link" ? { href: sanitizeUrl(node.props.href) } : {}) }, node.props.text);
  }
  return createElement(
    tag,
    { ...common, ...(node.type === "link" ? { href: sanitizeUrl(node.props.href) } : {}) },
    scene ? [<SceneCanvas key="sf-scene" node={node} />, ...node.children.map((c) => <NodeView key={c} id={c} />)] : node.children.map((c) => <NodeView key={c} id={c} />),
  );
});

function EditableText({ node, tag, common }: { node: SFNode; tag: string; common: Record<string, unknown> }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, []);
  const finish = (save: boolean) => {
    const s = useEditor.getState();
    const text = (ref.current?.innerText ?? "").replace(/\n+$/, "");
    if (save && text !== node.props.text) {
      s.commit("Edit text", (_p, page) => {
        const n = page.nodes[node.id];
        if (n) n.props.text = text;
      });
    }
    s.set("editingTextId", null);
  };
  return createElement(
    tag,
    {
      ...common,
      ref,
      contentEditable: "plaintext-only",
      suppressContentEditableWarning: true,
      style: { ...(common.style as object), outline: "2px solid var(--color-accent)", outlineOffset: 2, cursor: "text", userSelect: "text" },
      onBlur: () => finish(true),
      onKeyDown: (e: React.KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") finish(false);
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          (e.target as HTMLElement).blur();
        }
      },
    },
    node.props.text,
  );
}
