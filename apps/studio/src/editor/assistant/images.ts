"use client";
/**
 * Images for Claude: screenshots of the editor canvas (`view_page` tool) and
 * reference images joined by the user. Large pages are cut into tiles so that
 * details stay readable (the API downsizes images above ~1568 px).
 */
import { domToCanvas, waitUntilLoad } from "modern-screenshot";
import { useEditor } from "../store";

export interface ApiImage { media_type: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; data: string }
export interface Tiles { images: ApiImage[]; width: number; truncated: boolean }

const TILE_H = 1400;
const MAX_W = 1100;

function frames(n = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (k: number) => (k <= 0 ? resolve() : requestAnimationFrame(() => step(k - 1)));
    step(n);
  });
}

/** Cut a canvas into JPEG tiles, top to bottom. */
export function canvasToTiles(canvas: HTMLCanvasElement, maxTiles: number): Tiles {
  const scale = Math.min(1, MAX_W / canvas.width);
  const w = Math.max(1, Math.round(canvas.width * scale));
  const fullH = Math.round(canvas.height * scale);
  const tiles = Math.min(maxTiles, Math.max(1, Math.ceil(fullH / TILE_H)));
  const images: ApiImage[] = [];
  for (let i = 0; i < tiles; i++) {
    const h = Math.min(TILE_H, fullH - i * TILE_H);
    if (h <= 0) break;
    const tile = document.createElement("canvas");
    tile.width = w;
    tile.height = h;
    const ctx = tile.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(canvas, 0, (i * TILE_H) / scale, canvas.width, h / scale, 0, 0, w, h);
    images.push({ media_type: "image/jpeg", data: tile.toDataURL("image/jpeg", 0.82).split(",")[1]! });
  }
  return { images, width: w, truncated: fullH > tiles * TILE_H };
}

/** A user image (file or paste), resized and tiled for the API. */
export async function prepareImageFile(file: File, maxTiles = 3): Promise<Tiles> {
  if (!file.type.startsWith("image/")) throw new Error("Ce fichier n'est pas une image");
  if (file.size > 25 * 1024 * 1024) throw new Error("Image trop lourde (25 Mo max)");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvasToTiles(canvas, maxTiles);
}

const PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"><rect width="4" height="3" fill="#e2e8f0"/></svg>')}`;

/**
 * Render a page in the editor canvas and screenshot it. The editor shows the
 * page (as Claude looks at it); the viewport and editor mode are restored.
 */
export async function capturePage(pageId: string, viewport: string): Promise<Tiles> {
  const s = useEditor.getState();
  if (!s.project) throw new Error("Aucun projet ouvert");
  const page = s.project.pages.find((p) => p.id === pageId);
  if (!page) throw new Error("Page introuvable");
  if (page.codeOverride) throw new Error("Cette page contient du code personnalisé : elle n'a pas de rendu visuel dans l'éditeur");
  const v = viewport.trim().toLowerCase();
  const bp = s.project.breakpoints.find((b) => b.id.toLowerCase() === v || b.label.toLowerCase() === v)
    ?? (/mobile|phone|téléphone/.test(v) ? s.project.breakpoints.find((b) => b.id === "mobile") : undefined)
    ?? (/tablet|tablette/.test(v) ? s.project.breakpoints.find((b) => b.id === "tablet") : undefined);
  const before = { viewportId: s.viewportId, viewportWidth: s.viewportWidth, mode: s.mode, selection: s.selection };

  if (s.pageId !== pageId) s.setPage(pageId);
  s.setViewport(bp?.id ?? "desktop");
  if (s.mode !== "design" && s.mode !== "split") s.set("mode", "design");
  try {
    await frames(3);
    const el = document.querySelector<HTMLElement>(`[data-sf-id="${CSS.escape(page.rootId)}"]`);
    if (!el) throw new Error("Le canvas n'est pas affiché");
    await Promise.race([Promise.all([waitUntilLoad(el), document.fonts.ready]), new Promise((r) => setTimeout(r, 4000))]);
    const scale = Math.min(1, MAX_W / Math.max(1, el.offsetWidth));
    const maxTiles = 6;
    const height = Math.min(el.scrollHeight, Math.ceil((maxTiles * TILE_H) / scale));
    const canvas = await domToCanvas(el, {
      scale,
      height,
      backgroundColor: "#ffffff",
      timeout: 15_000,
      fetch: { placeholderImage: PLACEHOLDER },
    });
    const tiles = canvasToTiles(canvas, maxTiles);
    return { ...tiles, width: el.offsetWidth, truncated: tiles.truncated || height < el.scrollHeight };
  } finally {
    const now = useEditor.getState();
    now.setViewport(before.viewportId, before.viewportWidth);
    if (now.mode !== before.mode) now.set("mode", before.mode);
  }
}
