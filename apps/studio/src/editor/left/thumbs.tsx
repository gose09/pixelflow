/**
 * Mini wireframes of the built-in blocks, drawn in SVG (no images to ship).
 * Purely illustrative: they show the shape of a block at a glance.
 */
import type { ReactNode } from "react";

const G = "#d7dbe3"; // grey blocks
const L = "#e9ecf1"; // light fills
const B = "#2563eb"; // accent
const T = "#9aa3b2"; // text lines

const r = (x: number, y: number, w: number, h: number, fill = G, rx = 1.5) => <rect key={`${x},${y},${w},${h},${fill}`} x={x} y={y} width={w} height={h} rx={rx} fill={fill} />;
const lines = (x: number, y: number, w: number, n: number, gap = 4) => Array.from({ length: n }, (_, i) => r(x, y + i * gap, i === n - 1 ? w * 0.6 : w, 1.6, T, 0.8));

const SHAPES: Record<string, ReactNode[]> = {
  navbar: [r(6, 30, 108, 12, "#fff", 2), r(10, 34, 14, 4, "#14161b"), r(48, 35, 9, 2), r(61, 35, 9, 2), r(74, 35, 9, 2), r(96, 33, 14, 6, B, 2)],
  "hero-centered": [r(30, 14, 60, 6, "#14161b"), r(38, 23, 44, 4), ...lines(36, 32, 48, 2), r(42, 44, 16, 7, B, 2), r(62, 44, 16, 7, "#fff", 2)],
  "hero-split": [r(8, 18, 44, 6, "#14161b"), r(8, 27, 34, 4), ...lines(8, 35, 44, 3), r(8, 50, 16, 6, B, 2), r(62, 10, 50, 52, L, 3), r(80, 28, 14, 14, G, 7)],
  features: [r(36, 8, 48, 4, "#14161b"), ...[8, 44, 80].flatMap((x) => [r(x, 18, 32, 46, "#fff", 2), r(x + 4, 22, 7, 7, B, 2), r(x + 4, 33, 20, 2.5, "#14161b"), ...lines(x + 4, 39, 24, 3)])],
  pricing: [r(36, 6, 48, 4, "#14161b"), ...[8, 44, 80].flatMap((x, i) => [r(x, 15, 32, 51, i === 1 ? "#14161b" : "#fff", 2), r(x + 4, 20, 14, 2.5, i === 1 ? "#fff" : T), r(x + 4, 26, 18, 5, i === 1 ? "#fff" : "#14161b"), ...lines(x + 4, 36, 22, 3), r(x + 4, 56, 24, 6, B, 2)])],
  testimonials: [r(30, 6, 60, 4, "#14161b"), ...[8, 44, 80].flatMap((x) => [r(x, 16, 32, 46, "#fff", 2), ...lines(x + 4, 21, 24, 4), r(x + 4, 50, 7, 7, G, 3.5), r(x + 13, 52, 14, 2.5, "#14161b")])],
  faq: [r(30, 6, 60, 5, "#14161b"), ...[18, 29, 40, 51].flatMap((y) => [r(14, y, 92, 8, "#fff", 2), r(18, y + 3, 50, 2, T), r(98, y + 2.5, 3, 3, B, 1.5)])],
  "scene-3d": [r(14, 8, 92, 56, "#e5e7eb", 4), <circle key="ring" cx="60" cy="36" r="15" fill="none" stroke={B} strokeWidth="7" />, <ellipse key="shine" cx="54" cy="27" rx="5" ry="2.5" fill="#93b4ff" transform="rotate(-30 54 27)" />],
  "hero-3d": [r(0, 0, 120, 72, "#09090b", 0), r(8, 18, 40, 5, "#fff"), r(8, 26, 30, 5, "#fff"), ...lines(8, 36, 40, 2), r(8, 48, 16, 7, B, 2), r(64, 10, 50, 52, "#1c1c22", 3),
    <path key="knot" d="M78 36c0-10 16-10 16 0s-16 10-16 0m4-6c8-6 16 2 10 10s-16 0-10-10" fill="none" stroke="#7c3aed" strokeWidth="4" strokeLinecap="round" />],
  accordion: [r(30, 6, 60, 5, "#14161b"), r(14, 16, 92, 8, "#fff", 2), r(18, 19, 46, 2, "#14161b"), r(98, 18.5, 4, 3, B, 1), r(14, 25, 92, 14, L, 2), ...lines(18, 29, 70, 2), ...[42, 52].flatMap((y) => [r(14, y, 92, 8, "#fff", 2), r(18, y + 3, 50, 2, T), r(98, y + 2.5, 4, 3, G, 1)])],
  tabs: [r(14, 10, 24, 7, B, 2), r(40, 10, 24, 7, "#fff", 2), r(66, 10, 24, 7, "#fff", 2), r(14, 19, 92, 0.8, G), r(14, 24, 92, 40, "#fff", 2), r(20, 30, 40, 3.5, "#14161b"), ...lines(20, 38, 72, 4)],
  contact: [r(30, 6, 60, 5, "#14161b"), r(22, 16, 36, 7, "#fff", 2), r(62, 16, 36, 7, "#fff", 2), r(22, 27, 76, 7, "#fff", 2), r(22, 38, 76, 16, "#fff", 2), r(22, 58, 22, 7, B, 2)],
  newsletter: [r(6, 18, 108, 36, "#14161b", 3), r(14, 26, 44, 4, "#fff"), ...lines(14, 34, 40, 2), r(66, 30, 28, 8, "#fff", 2), r(96, 30, 12, 8, B, 2)],
  gallery: [r(36, 4, 48, 4, "#14161b"), ...[8, 44, 80].flatMap((x) => [r(x, 13, 32, 24, L, 2), r(x, 40, 32, 24, L, 2)])],
  blog: [r(36, 4, 48, 4, "#14161b"), ...[8, 44, 80].flatMap((x) => [r(x, 13, 32, 52, "#fff", 2), r(x, 13, 32, 20, L, 2), r(x + 4, 37, 22, 3, "#14161b"), ...lines(x + 4, 44, 24, 3)])],
  products: [r(36, 4, 48, 4, "#14161b"), ...[6, 34, 62, 90].flatMap((x) => [r(x, 13, 24, 30, L, 2), r(x, 46, 18, 2.5, "#14161b"), r(x, 51, 10, 2.5, B), r(x, 57, 24, 6, "#fff", 2)])],
  cta: [r(6, 14, 108, 44, B, 4), r(30, 24, 60, 5, "#fff"), r(38, 33, 44, 2.5, "#bfd3ff"), r(48, 41, 24, 8, "#fff", 2)],
  footer: [r(4, 30, 112, 38, "#14161b", 2), r(10, 38, 16, 4, "#fff"), ...[46, 66, 86].flatMap((x) => [r(x, 38, 12, 2.5, "#fff"), r(x, 44, 14, 1.6, "#6b7280"), r(x, 49, 10, 1.6, "#6b7280")]), r(10, 60, 100, 0.6, "#374151")],
};

export function hasThumb(id: string): boolean {
  return id in SHAPES;
}

export function BlockThumb({ id, className }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 72" className={className} aria-hidden>
      <rect width="120" height="72" fill="#f3f5f8" />
      {SHAPES[id]}
    </svg>
  );
}

/** A whole page made of several blocks, stacked. */
export function PageThumb({ blocks, className }: { blocks: string[]; className?: string }) {
  if (!blocks.length) {
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden>
        <rect width="120" height="90" fill="#fff" />
        <rect x="46" y="31" width="28" height="28" rx="6" fill="none" stroke={G} strokeDasharray="3 3" />
        <path d="M60 39v12M54 45h12" stroke={T} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  const h = 90 / blocks.length;
  return (
    <svg viewBox="0 0 120 90" className={className} aria-hidden>
      <rect width="120" height="90" fill="#fff" />
      {blocks.map((b, i) => (
        <svg key={`${b}${i}`} x="0" y={i * h} width="120" height={h} viewBox="0 0 120 72" preserveAspectRatio="none">
          <rect width="120" height="72" fill={i % 2 ? "#f7f8fa" : "#fff"} />
          {SHAPES[b]}
        </svg>
      ))}
    </svg>
  );
}
