"use client";
import { useEffect } from "react";
import {
  copySelection, cutSelection, deleteSelection, duplicateSelection, nudgeOrder, pasteClipboard, selectParent, toggleHidden, wrapSelection,
} from "../actions";
import { useEditor } from "../store";

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t?.closest("input, textarea, select, [contenteditable], .cm-editor");
}

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useEditor.getState();
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      // Undo/redo work everywhere except inside text fields (they have their own).
      if (mod && key === "z" && !isTyping(e)) {
        e.preventDefault();
        return e.shiftKey ? s.redo() : s.undo();
      }
      if (mod && key === "y" && !isTyping(e)) {
        e.preventDefault();
        return s.redo();
      }
      if (mod && key === "s") {
        e.preventDefault();
        window.dispatchEvent(new Event("sf:save"));
        return;
      }
      if (isTyping(e)) return;
      if (mod && (key === "=" || key === "+")) { e.preventDefault(); return s.setZoom(s.zoom * 1.2); }
      if (mod && key === "-") { e.preventDefault(); return s.setZoom(s.zoom / 1.2); }
      if (mod && key === "0") { e.preventDefault(); return s.setZoom(1); }
      if (e.shiftKey && e.code === "Digit1") { e.preventDefault(); window.dispatchEvent(new Event("sf:fit")); return; }
      if (s.mode === "preview" || s.mode === "code") return;
      const has = s.selection.length > 0;
      if (mod && key === "d" && has) { e.preventDefault(); return duplicateSelection(); }
      if (mod && key === "c" && has) { e.preventDefault(); return copySelection(); }
      if (mod && key === "x" && has) { e.preventDefault(); return cutSelection(); }
      if (mod && key === "v") { e.preventDefault(); return pasteClipboard(); }
      if (mod && key === "g" && has) { e.preventDefault(); return wrapSelection(); }
      if ((key === "delete" || key === "backspace") && has) { e.preventDefault(); return deleteSelection(); }
      if (key === "escape") return selectParent();
      if (key === "enter" && has) {
        const page = s.project?.pages.find((p) => p.id === s.pageId);
        const first = page?.nodes[s.selection[0]!]?.children[0];
        if (first) s.select([first]);
        return;
      }
      if (mod && key === "arrowup") { e.preventDefault(); return nudgeOrder(-1); }
      if (mod && key === "arrowdown") { e.preventDefault(); return nudgeOrder(1); }
      if (e.shiftKey && mod && key === "h" && has) { e.preventDefault(); return toggleHidden(s.selection); }
      if (key === "g" && !mod) return s.set("showGrid", !s.showGrid);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
