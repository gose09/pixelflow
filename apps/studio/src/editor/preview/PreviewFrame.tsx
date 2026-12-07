"use client";
import { useEffect, useMemo, useState } from "react";
import { currentPage, useEditor } from "../store";
import { buildPreviewHtml } from "./preview-html";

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

  const key = useMemo(() => `${nonce}`, [nonce]);
  if (!project || !page) return null;
  return (
    <div className="flex h-full flex-col overflow-auto bg-canvas p-6" data-testid="preview">
      <div className="mx-auto mb-2 flex shrink-0 items-center justify-between text-2xs text-muted" style={{ width }}>
        <span>Aperçu · {page.name} · Tailwind v4 (isolé)</span>
        <button type="button" className="text-accent-2 hover:underline" onClick={() => setNonce((n) => n + 1)}>Rejouer les animations</button>
      </div>
      <iframe
        key={key}
        title="Aperçu de la page"
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        srcDoc={html}
        className="mx-auto shrink-0 rounded-sm bg-white shadow-2xl"
        style={{ width, height: "100%", minHeight: 600, border: 0 }}
      />
    </div>
  );
}
