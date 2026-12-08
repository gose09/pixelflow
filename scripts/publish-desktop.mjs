#!/usr/bin/env node
/**
 * Publie une version de l'application de bureau sur un serveur StudioFlow.
 *
 *   node scripts/publish-desktop.mjs --server http://homelab:3000 --user admin [--dir apps/desktop/release] [--notes "…"]
 *
 * Mot de passe : variable STUDIOFLOW_PASSWORD, sinon demandé au clavier (serveur sans comptes : aucun).
 * Envoie les installateurs puis les fichiers latest*.yml (en dernier : l'application ne voit
 * la nouvelle version qu'une fois tout en ligne).
 */
import { createReadStream } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { Readable } from "node:stream";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]?.startsWith("--") ? "" : all[i + 1] ?? ""]] : acc), []),
);
const server = (args.server ?? "").replace(/\/+$/, "");
const dir = path.resolve(args.dir || "apps/desktop/release");
if (!server) {
  console.error("Usage : node scripts/publish-desktop.mjs --server http://homelab:3000 --user admin [--dir apps/desktop/release] [--notes \"…\"]");
  process.exit(1);
}

const PATTERN = /\.(exe|msi|dmg|zip|AppImage|deb|rpm|blockmap|yml)$/;
const files = (await readdir(dir)).filter((f) => PATTERN.test(f) && !f.startsWith("builder-")).sort((a, b) => Number(a.endsWith(".yml")) - Number(b.endsWith(".yml")));
const yml = files.find((f) => /^latest.*\.yml$/.test(f));
if (!yml) {
  console.error(`Aucun latest*.yml dans ${dir} : lance d'abord « npm run dist » dans apps/desktop.`);
  process.exit(1);
}
const version = /^version:\s*['"]?([^'"\s]+)/m.exec(await readFile(path.join(dir, yml), "utf8"))?.[1];
if (!version) throw new Error(`Version introuvable dans ${yml}`);

const headers = { origin: server };
const status = await fetch(`${server}/api/auth/status`).then((r) => r.json());
if (status.enabled) {
  const username = args.user || "admin";
  let password = process.env.STUDIOFLOW_PASSWORD;
  if (!password) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    password = await rl.question(`Mot de passe de ${username} : `);
    rl.close();
  }
  const res = await fetch(`${server}/api/auth/login`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error(`Connexion refusée : ${(await res.json().catch(() => ({}))).error ?? res.status}`);
  headers.cookie = (res.headers.get("set-cookie") ?? "").split(";")[0];
}

const check = async (res, what) => {
  if (!res.ok) throw new Error(`${what} : ${(await res.json().catch(() => ({}))).error ?? `erreur ${res.status}`}`);
};
await check(
  await fetch(`${server}/api/desktop/releases`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ version, notes: args.notes ?? "" }),
  }),
  "Création de la version",
);
console.log(`Version ${version} → ${server}`);
for (const f of files) {
  const { size } = await stat(path.join(dir, f));
  process.stdout.write(`  ${f} (${(size / 1024 / 1024).toFixed(1)} Mo)… `);
  const res = await fetch(`${server}/api/desktop/releases/${encodeURIComponent(version)}/files/${encodeURIComponent(f)}`, {
    method: "PUT",
    headers: { ...headers, "content-type": "application/octet-stream", "content-length": String(size) },
    body: Readable.toWeb(createReadStream(path.join(dir, f))),
    duplex: "half",
  });
  await check(res, f);
  console.log("ok");
}
console.log(`Publié. Les applications installées proposeront la mise à jour ${version}.`);
