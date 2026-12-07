/** URL policy shared by the schema consumers, the parser, the canvas and the exporter. */
const SAFE_URL_RE = /^(https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+|tel:[+\d\s().-]+|#[\w-]*|\/[^\s"'<>]*|\.{1,2}\/[^\s"'<>]*)$/i;

export function isSafeUrl(url: string): boolean {
  return SAFE_URL_RE.test(url.trim());
}

/** Returns the url when allowed, otherwise "#". Blocks javascript:, data:, vbscript: … */
export function sanitizeUrl(url: string | undefined): string {
  if (!url) return "#";
  return isSafeUrl(url) ? url.trim() : "#";
}

/** Image/video sources: same policy (data: URIs are not allowed; upload assets instead). */
export const sanitizeSrc = sanitizeUrl;

/** "Hero section 2" -> "HeroSection2"; guarantees a valid, non-reserved JS identifier. */
export function toComponentName(input: string, fallback = "Section"): string {
  const words = input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let name = words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
  if (!name) name = fallback;
  if (/^\d/.test(name)) name = `${fallback}${name}`;
  return name.slice(0, 60);
}
