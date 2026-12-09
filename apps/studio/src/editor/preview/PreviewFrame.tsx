"use client";
import { useEffect, useState } from "react";
import { currentPage, useEditor } from "../store";
import { buildPreviewHtml } from "./preview-html";
import { PreviewViewport } from "./PreviewViewport";

/**
 * Real rendering of the page: generated classes compiled by Tailwind v4 inside
 * a sandboxed iframe with an opaque origin (no cookies, storage or app access).
 */
export function PreviewFrame() {
  const project = useEditor((s) => s.project);
  const page = useEditor((s) => currentPage(s));
  const width = useEditor((s) => s.viewportWidth);
  const [html, setHtml] = useState("");
  const [nonce, setNonce] = useState(0);

  // Debounce rebuilds while editing in split view.
  useEffect(() => {
    if (!project || !page) return;
    const t = setTimeout(() => setHtml(buildPreviewHtml(project, page, window.location.origin)), 150);
    return () => clearTimeout(t);
  }, [project, page]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== "null" || e.data?.type !== "sf-navigate") return;
      const s = useEditor.getState();
      const target = s.project?.pages.find((p) => p.path === e.data.path);
      if (target) s.setPage(target.id);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  const [scale, setScale] = useState(1);
  if (!project || !page) return null;
  return (
    <div className="flex h-full flex-col bg-canvas p-6" data-testid="preview">
      <div className="mb-2 flex shrink-0 items-center justify-between gap-3 text-2xs text-muted">
        <span>Aperçu · {page.name} · {width} px{scale < 1 ? ` · réduit à ${Math.round(scale * 100)} %` : ""}</span>
        <button type="button" className="text-accent-2 hover:underline" onClick={() => setNonce((n) => n + 1)}>Rejouer les animations</button>
      </div>
      <PreviewViewport html={html} width={width} reloadKey={nonce} onScale={setScale} />
    </div>
  );
}
