#!/usr/bin/env node
/**
 * Regenerate the README screenshots in docs/screenshots/.
 *
 *   pnpm build && node scripts/screenshots.mjs
 *
 * Starts the built studio on a free port with an empty, temporary data folder
 * (so no personal project ends up in the pictures), drives it with Playwright,
 * then stops it.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const studio = path.join(root, "apps/studio");
const out = path.join(root, "docs/screenshots");
const { chromium } = createRequire(path.join(studio, "package.json"))("@playwright/test");
const port = Number(process.env.PORT ?? 3300);
const base = `http://127.0.0.1:${port}`;

const data = mkdtempSync(path.join(os.tmpdir(), "studioflow-shots-"));
mkdirSync(out, { recursive: true });
const server = spawn("npx", ["next", "start", "-H", "127.0.0.1", "-p", String(port)], {
  cwd: studio,
  env: { ...process.env, STUDIOFLOW_DATA_DIR: data, ANTHROPIC_API_KEY: "" },
  stdio: "inherit",
  // Own process group, so stopping it also stops the Next.js server started by npx.
  detached: process.platform !== "win32",
});

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Le studio ne démarre pas : lancez d'abord `pnpm build`.");
}

async function main() {
  await waitForServer();
  // Software WebGL so the three.js scenes render in headless Chromium.
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  const p = await ctx.newPage();
  const shot = async (name) => {
    await p.waitForTimeout(800);
    await p.screenshot({ path: path.join(out, `${name}.png`) });
    console.log(`docs/screenshots/${name}.png`);
  };

  // A project made from a site template, then a blank one built block by block.
  await p.goto(base + "/");
  await p.getByTestId("new-project-name").fill("Le Bistrot");
  await p.getByTestId("site-template-restaurant").click();
  await p.getByTestId("editor").waitFor();
  await shot("modele-restaurant");
  await p.goto(base + "/");
  await p.getByTestId("new-project-name").fill("Portfolio");
  await p.getByTestId("create-project").click();
  await p.getByTestId("editor").waitFor();
  await p.getByTestId("tab-add").click();
  for (const t of ["hero-3d", "features", "pricing", "accordion", "footer"]) {
    await p.getByTestId(`tpl-${t}`).click();
    await p.waitForTimeout(150);
  }
  await p.waitForTimeout(1500);
  await p.locator('[data-sf-frame] [data-sf-type="container"]').filter({ has: p.locator("canvas") }).last().click({ position: { x: 10, y: 10 } });
  await shot("scene-3d");
  await shot("editeur");
  await p.locator("[data-sf-frame] h2").first().click();
  await shot("proprietes");
  await p.locator("[data-sf-frame] button", { hasText: "Puis-je exporter" }).click();
  await p.getByTestId("tab-interactions").click();
  await shot("interactions");
  await p.getByTestId("mode-code").click();
  await shot("code-react");
  await p.getByTestId("code-target").selectOption("vue");
  await shot("code-vue");
  await p.getByTestId("code-target").selectOption("react-tailwind");
  await p.getByTestId("mode-preview").click();
  await shot("apercu");
  await p.getByTestId("export").click();
  await p.getByTestId("export-target-solid").click();
  await shot("export");
  await p.keyboard.press("Escape");
  await p.goto(base + "/");
  await shot("accueil");

  // Accounts last: creating the admin turns the login on.
  await p.goto(base + "/utilisateurs");
  await p.getByTestId("users-setup").click();
  await p.getByTestId("setup-name").fill("Admin");
  await p.getByTestId("setup-username").fill("admin");
  await p.getByTestId("setup-password").fill("motdepasse-admin");
  await p.getByTestId("setup-confirm").fill("motdepasse-admin");
  await p.getByRole("button", { name: "Créer le compte" }).click();
  await p.waitForURL(/bienvenue/);
  await p.getByTestId("user-name").fill("Paul Éditeur");
  await p.getByTestId("user-username").fill("paul");
  await p.getByTestId("user-password").fill("motdepasse-paul");
  await p.getByTestId("add-user").click();
  await p.getByTestId("invite-for").fill("Léa");
  await p.getByTestId("create-invite").click();
  await p.getByTestId("invite-link").waitFor();
  await shot("utilisateurs");

  // A client account: the team shares "Le Bistrot", the client watches it live.
  await p.request.post(base + "/api/users", { data: { name: "Claire Cliente", username: "claire", password: "motdepasse-claire", role: "client" } });
  await p.goto(base + "/");
  const card = p.getByTestId("project-card").filter({ hasText: "Le Bistrot" }).locator("..");
  await card.hover();
  await card.getByRole("button", { name: /Actions pour/ }).click();
  await p.getByRole("menuitem", { name: "Partager…" }).click();
  await p.getByTestId("share-claire").selectOption("viewer");
  await shot("partager");
  await p.keyboard.press("Escape");
  const client = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  const c = await client.newPage();
  await c.goto(base + "/login");
  await c.getByTestId("login-username").fill("claire");
  await c.getByTestId("login-password").fill("motdepasse-claire");
  await c.getByRole("button", { name: "Se connecter" }).click();
  await c.waitForURL((u) => !u.pathname.startsWith("/login"));
  await c.getByTestId("project-card").click();
  await c.getByTestId("live-status").filter({ hasText: "En direct" }).waitFor();
  await c.waitForTimeout(2000);
  await c.screenshot({ path: path.join(out, "vue-client.png") });
  console.log("docs/screenshots/vue-client.png");
  await client.close();
  await browser.close();
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      if (process.platform === "win32") server.kill();
      else process.kill(-server.pid);
    } catch {}
    rmSync(data, { recursive: true, force: true });
  });
