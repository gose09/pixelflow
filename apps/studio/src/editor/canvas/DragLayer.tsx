"use client";
import { createPortal } from "react-dom";
import { useDrag } from "./dnd";

/** Ghost label following the pointer and the drop indicator, in screen space. */
export function DragLayer() {
  const { payload, x, y, drop } = useDrag();
  if (!payload || typeof document === "undefined") return null;
  const ind = drop?.indicator;
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[100]">
      {ind &&
        (ind.inside ? (
          <div
            className="absolute rounded-sm border-2 border-accent bg-accent/10"
            style={{ left: ind.x, top: ind.y, width: ind.w, height: ind.h }}
          />
        ) : (
          <div
            className="absolute rounded-full bg-accent shadow-[0_0_0_1px_rgb(255_255_255/0.6)]"
            style={{ left: ind.x - (ind.w ? 0 : 1.5), top: ind.y - (ind.h ? 0 : 1.5), width: Math.max(ind.w, 3), height: Math.max(ind.h, 3) }}
          />
        ))}
      <div
        className="absolute flex items-center gap-1.5 rounded-md border border-accent/60 bg-panel-2/95 px-2 py-1 text-2xs font-medium text-fg shadow-xl"
        style={{ left: x + 12, top: y + 12 }}
      >
        {payload.label}
        {!drop && <span className="text-danger">· no drop</span>}
      </div>
    </div>,
    document.body,
  );
}
