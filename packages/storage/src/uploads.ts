/**
 * Validation of imported files: extension, declared MIME type *and* binary
 * signature must agree; SVGs containing active content are rejected.
 */
import { ASSET_KINDS } from "@studioflow/core";

type Kind = (typeof ASSET_KINDS)[number];

interface FormatSpec {
  ext: string[];
  mime: string[];
  kind: Kind;
  maxBytes: number;
  check: (b: Uint8Array) => boolean;
}

const MB = 1024 * 1024;
const startsWith = (b: Uint8Array, sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v);
const ascii = (b: Uint8Array, start: number, len: number) => String.fromCharCode(...b.slice(start, start + len));

export const FORMATS: FormatSpec[] = [
  { ext: ["png"], mime: ["image/png"], kind: "image", maxBytes: 10 * MB, check: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]) },
  { ext: ["jpg", "jpeg"], mime: ["image/jpeg"], kind: "image", maxBytes: 10 * MB, check: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  { ext: ["webp"], mime: ["image/webp"], kind: "image", maxBytes: 10 * MB, check: (b) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP" },
  { ext: ["gif"], mime: ["image/gif"], kind: "image", maxBytes: 10 * MB, check: (b) => ascii(b, 0, 4) === "GIF8" },
  { ext: ["avif"], mime: ["image/avif"], kind: "image", maxBytes: 10 * MB, check: (b) => ascii(b, 4, 8).startsWith("ftypavi") },
  { ext: ["svg"], mime: ["image/svg+xml"], kind: "image", maxBytes: 2 * MB, check: (b) => isSafeSvg(new TextDecoder().decode(b)) },
  { ext: ["woff2"], mime: ["font/woff2", "application/octet-stream"], kind: "font", maxBytes: 5 * MB, check: (b) => ascii(b, 0, 4) === "wOF2" },
  { ext: ["woff"], mime: ["font/woff", "application/octet-stream"], kind: "font", maxBytes: 5 * MB, check: (b) => ascii(b, 0, 4) === "wOFF" },
  { ext: ["ttf"], mime: ["font/ttf", "application/octet-stream", "application/x-font-ttf"], kind: "font", maxBytes: 5 * MB, check: (b) => startsWith(b, [0, 1, 0, 0]) || ascii(b, 0, 4) === "true" },
  { ext: ["otf"], mime: ["font/otf", "application/octet-stream"], kind: "font", maxBytes: 5 * MB, check: (b) => ascii(b, 0, 4) === "OTTO" },
  { ext: ["mp4"], mime: ["video/mp4"], kind: "video", maxBytes: 100 * MB, check: (b) => ascii(b, 4, 4) === "ftyp" },
  { ext: ["webm"], mime: ["video/webm"], kind: "video", maxBytes: 100 * MB, check: (b) => startsWith(b, [0x1a, 0x45, 0xdf, 0xa3]) },
  { ext: ["pdf"], mime: ["application/pdf"], kind: "file", maxBytes: 20 * MB, check: (b) => ascii(b, 0, 5) === "%PDF-" },
  // 3D models for the « Scène 3D » block (binary glTF).
  { ext: ["glb"], mime: ["model/gltf-binary", "application/octet-stream"], kind: "file", maxBytes: 30 * MB, check: (b) => ascii(b, 0, 4) === "glTF" },
];

export function isSafeSvg(text: string): boolean {
  if (!/<svg[\s>]/i.test(text)) return false;
  return !/<script|<foreignObject|\son[a-z]+\s*=|javascript:|<!ENTITY|xlink:href\s*=\s*["']?(?!#)|href\s*=\s*["']?(?!#)|<iframe|<embed|<object/i.test(text);
}

export class UploadError extends Error {}

export interface ValidatedUpload {
  kind: Kind;
  ext: string;
  mime: string;
  safeBaseName: string;
}

export function validateUpload(originalName: string, declaredMime: string, bytes: Uint8Array): ValidatedUpload {
  const m = /^(.*)\.([A-Za-z0-9]+)$/.exec(originalName.trim());
  if (!m) throw new UploadError("Le fichier n'a pas d'extension");
  const ext = m[2]!.toLowerCase();
  const spec = FORMATS.find((f) => f.ext.includes(ext));
  if (!spec) throw new UploadError(`Type de fichier non pris en charge : .${ext}`);
  if (declaredMime && !spec.mime.includes(declaredMime)) throw new UploadError(`Le type MIME ${declaredMime} ne correspond pas à .${ext}`);
  if (bytes.byteLength === 0) throw new UploadError("Fichier vide");
  if (bytes.byteLength > spec.maxBytes) throw new UploadError(`Fichier trop lourd (max ${spec.maxBytes / MB} Mo)`);
  if (!spec.check(bytes)) throw new UploadError(ext === "svg" ? "Le SVG contient du contenu actif ou externe" : `Le contenu du fichier n’est pas un .${ext} valide`);
  const safeBaseName = m[1]!.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "asset";
  return { kind: spec.kind, ext: ext === "jpeg" ? "jpg" : ext, mime: spec.mime[0]!, safeBaseName };
}
