// Generates packages/core/src/codegen/icon-svgs.generated.ts: the SVG body of each
// icon of ICON_NAMES, taken from the lucide-react version used by the studio.
// Non-React export targets inline these SVGs (no icon dependency).
// Usage: node scripts/gen-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(path.join(root, "apps/studio/package.json"));
const pkgDir = path.dirname(require.resolve("lucide-react/package.json"));
const version = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8")).version;
const index = readFileSync(path.join(pkgDir, "dist/esm/lucide-react.js"), "utf8");
const iconsSrc = readFileSync(path.join(root, "packages/core/src/codegen/icons.ts"), "utf8");
const names = [...iconsSrc.slice(iconsSrc.indexOf("ICON_NAMES"), iconsSrc.indexOf("] as const")).matchAll(/"([A-Za-z0-9]+)"/g)].map((m) => m[1]);

const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const out = {};
for (const name of names) {
  const m = index.match(new RegExp(`default as ${name}[,\\s][^;]*from '(\\./icons/[a-z0-9-]+\\.js)'`));
  if (!m) throw new Error(`Icône introuvable dans lucide-react : ${name}`);
  const mod = await import(pathToFileURL(path.join(pkgDir, "dist/esm", m[1])).href);
  out[name] = mod.__iconNode
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${esc(v)}"`).join(" ")} />`)
    .join("");
}
const body = Object.entries(out).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join("\n");
writeFileSync(
  path.join(root, "packages/core/src/codegen/icon-svgs.generated.ts"),
  `// Généré par scripts/gen-icons.mjs depuis lucide-react ${version} (licence ISC). Ne pas modifier.\nexport const ICON_SVGS: Record<string, string> = {\n${body}\n};\n`,
);
console.log(`${names.length} icônes écrites (lucide-react ${version})`);
