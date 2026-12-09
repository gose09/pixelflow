"use client";
import { useLayoutEffect, useRef, useState } from "react";

/**
 * Sandboxed iframe rendered at the real viewport width (so media queries match),
 * scaled down to fit the available space when the panel is narrower.
 */
export function PreviewViewport({ html, width, reloadKey, title = "Aperçu de la page", onScale }: {
  html: string;
  width: number;
  reloadKey?: string | number;
  title?: string;
  onScale?: (scale: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = box.w > 0 && width > box.w ? box.w / width : 1;
  useLayoutEffect(() => onScale?.(scale), [scale, onScale]);
  const height = Math.max(box.h, 300);

  return (
    <div ref={ref} className="relative min-h-0 w-full flex-1 overflow-hidden">
      {box.w > 0 && (
        <div className="mx-auto overflow-hidden rounded-sm bg-white shadow-2xl" style={{ width: width * scale, height }}>
          <iframe
            key={reloadKey}
            title={title}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            srcDoc={html}
            data-scale={scale.toFixed(3)}
            style={{ width, height: height / scale, border: 0, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: "0 0", display: "block" }}
          />
        </div>
      )}
    </div>
  );
}
