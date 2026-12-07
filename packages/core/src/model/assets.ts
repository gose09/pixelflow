/** Assets bundled with StudioFlow (available in every project and export). */
export const PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e4e4e7"/><stop offset="1" stop-color="#d4d4d8"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><g fill="none" stroke="#a1a1aa" stroke-width="12" stroke-linejoin="round"><rect x="480" y="320" width="240" height="170" rx="18"/><path d="m500 470 70-70 50 50 30-30 50 50"/><circle cx="650" cy="365" r="16"/></g></svg>`;

export const BUILTIN_ASSETS: Record<string, { mime: string; content: string }> = {
  "placeholder.svg": { mime: "image/svg+xml", content: PLACEHOLDER_SVG },
};

export const ASSET_URL_PREFIX = "/assets/";

/** "/assets/hero.webp" -> "hero.webp"; null for other URLs. */
export function assetFileName(src: string | undefined): string | null {
  if (!src?.startsWith(ASSET_URL_PREFIX)) return null;
  const name = src.slice(ASSET_URL_PREFIX.length);
  return /^[a-z0-9][a-z0-9._-]*$/.test(name) ? name : null;
}
