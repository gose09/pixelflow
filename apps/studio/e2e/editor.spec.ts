import { expect, test, type Page } from "@playwright/test";

async function newProject(page: Page, name: string) {
  await page.goto("/");
  await page.getByTestId("new-project-name").fill(name);
  await page.getByTestId("create-project").click();
  await expect(page.getByTestId("editor")).toBeVisible();
}

async function waitSaved(page: Page) {
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", { timeout: 10_000 });
}

/** Replace the whole content of the CodeMirror editor. */
async function setCode(page: Page, code: string) {
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
  await page.waitForTimeout(700);
}

const page = (body: string) => `export default function HomePage() {\n  return (\n    <main className="min-h-screen">\n      ${body}\n    </main>\n  );\n}\n`;

test("build a page, edit properties, see code, autosave and reload", async ({ page: p }) => {
  await newProject(p, "E2E Basics");
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-button").click();
  const button = p.locator("[data-sf-frame] button");
  await expect(button).toHaveText("Découvrir nos services");

  // Edit the text from the properties panel.
  const text = p.getByTestId("properties").getByLabel("Texte", { exact: true });
  await text.fill("Nous contacter");
  await text.blur();
  await expect(button).toHaveText("Nous contacter");

  // Change the radius through a token.
  const radius = p.getByTestId("properties").getByLabel("Arrondi", { exact: true });
  await radius.fill("full");
  await radius.press("Enter");

  await p.getByTestId("mode-code").click();
  const code = p.getByTestId("code-panel");
  await expect(code).toContainText("rounded-full");
  await expect(code).toContainText("Nous contacter");

  await waitSaved(p);
  await p.reload();
  await expect(p.locator("[data-sf-frame] button")).toHaveText("Nous contacter");
});

test("drag a component from the library onto the canvas", async ({ page: p }) => {
  await newProject(p, "E2E Drag");
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-hero-centered").click();
  await expect(p.locator("[data-sf-frame] h1")).toBeVisible();

  const item = p.getByTestId("tpl-faq");
  await item.scrollIntoViewIfNeeded();
  const from = (await item.boundingBox())!;
  const to = (await p.locator("[data-sf-frame] h1").boundingBox())!;
  await p.mouse.move(from.x + 30, from.y + 10);
  await p.mouse.down();
  await p.mouse.move(from.x + 60, from.y + 20, { steps: 4 });
  await p.mouse.move(to.x + to.width / 2, to.y + 4, { steps: 12 });
  await p.mouse.up();
  await expect(p.locator("[data-sf-frame] h2", { hasText: "Questions fréquentes" })).toBeVisible();

  // Undo removes it again.
  await p.keyboard.press("ControlOrMeta+z");
  await expect(p.locator("[data-sf-frame] h2", { hasText: "Questions fréquentes" })).toHaveCount(0);
});

test("code to design sync, syntax errors and preserved custom code", async ({ page: p }) => {
  await newProject(p, "E2E Code");
  await p.getByTestId("mode-split").click();

  await setCode(p, page(`<h1 className="text-5xl font-bold text-[#2563eb] max-md:text-3xl">Bonjour depuis le code</h1>`));
  const h1 = p.locator("[data-sf-frame] h1");
  await expect(h1).toHaveText("Bonjour depuis le code");
  await expect(h1).toHaveCSS("font-size", "48px");
  await expect(h1).toHaveCSS("color", "rgb(37, 99, 235)");

  // Syntax error: shown with a position, design untouched.
  await p.keyboard.insertText("<div");
  await expect(p.getByTestId("code-panel").getByRole("status")).toContainText("Ligne");
  await expect(h1).toHaveText("Bonjour depuis le code");

  // Out-of-scope code is preserved and the canvas is paused.
  await setCode(p, page(`{["a", "b"].map((x) => <p key={x}>{x}</p>)}`));
  await expect(p.getByText("Synchro visuelle en pause")).toBeVisible();
  await expect(p.getByTestId("code-panel")).toContainText(".map(");
  await p.getByRole("button", { name: "Abandonner le code et reprendre" }).click();
  await expect(p.getByText("Synchro visuelle en pause")).toHaveCount(0);
  await expect(h1).toHaveText("Bonjour depuis le code");
});

test("responsive overrides generate max-* variants", async ({ page: p }) => {
  await newProject(p, "E2E Responsive");
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-grid").click();
  await p.getByRole("radio", { name: "Mobile" }).click();
  const gap = p.getByTestId("properties").getByLabel("Écart");
  await gap.fill("8");
  await gap.press("Enter");
  await p.getByTestId("mode-code").click();
  await expect(p.getByTestId("code-panel")).toContainText("max-md:gap-2");
  await expect(p.getByTestId("code-panel")).toContainText("max-md:grid-cols-1");
});

test("pages, SEO and export report", async ({ page: p }) => {
  await newProject(p, "E2E Pages");
  await p.getByTestId("tab-pages").click();
  await p.getByTestId("add-page").click();
  await p.getByTestId("new-page-name").fill("À propos");
  await p.getByTestId("create-page").click();
  await expect(p.getByTestId("page-switcher")).toContainText("À propos");
  const desc = p.getByLabel("Description");
  await desc.fill("Notre équipe et notre histoire");
  await desc.blur();
  await waitSaved(p);

  await p.getByTestId("export").click();
  await expect(p.getByText("app/a-propos/page.tsx")).toBeVisible();
  await expect(p.getByText("design/design.json")).toBeVisible();
});

test("preview runs in an isolated sandbox", async ({ page: p }) => {
  await newProject(p, "E2E Preview");
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-cta").click();
  await p.getByTestId("mode-preview").click();
  const frame = p.locator('iframe[title="Aperçu de la page"]');
  await expect(frame).toHaveAttribute("sandbox", "allow-scripts");
  const h2 = p.frameLocator('iframe[title="Aperçu de la page"]').locator("h2");
  await expect(h2).toHaveText("Prêt à vous lancer ?");
  // Tailwind compiled the generated classes inside the sandbox.
  await expect(h2).toHaveCSS("color", "rgb(255, 255, 255)");
});

test("animations: library, custom timeline, triggers and real code", async ({ page: p }) => {
  await newProject(p, "E2E Animations");
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-heading").click();
  const h2 = p.locator("[data-sf-frame] h2");
  await expect(h2).toBeVisible();

  // Apply a built-in effect from the library to the selected element.
  await p.getByTestId("tab-animations").click();
  const pop = p.getByTestId("anim-pop");
  await pop.hover();
  await pop.getByRole("button", { name: "Appliquer" }).click();
  const props = p.getByTestId("properties");
  await expect(props.getByLabel("Effet d'animation")).toHaveValue("pop");

  // Loop it on hover, twice, back and forth.
  await props.getByLabel("Déclencheur").selectOption("hover");
  await props.getByLabel("Répétitions").selectOption("0");
  await props.getByLabel("Sens de lecture").selectOption("alternate");
  await p.getByTestId("mode-split").click();
  await expect(p.getByTestId("code-panel")).toContainText("motion-safe:hover:animate-[sf-pop_500ms_ease-out_0ms_infinite_alternate_both]");
  await p.getByTestId("mode-design").click();

  // Customize: creates an editable timeline and switches the element to it.
  await props.getByRole("button", { name: "Personnaliser" }).click();
  const editor = p.getByTestId("timeline-editor");
  await expect(editor).toBeVisible();
  await expect(editor.getByRole("button", { name: /^Étape/ })).toHaveCount(3);

  // Add a step by double-clicking the track, then animate its rotation.
  const track = editor.getByTestId("timeline-track");
  const box = (await track.boundingBox())!;
  await p.mouse.dblclick(box.x + box.width * 0.3, box.y + box.height / 2);
  await expect(editor.getByRole("button", { name: /^Étape/ })).toHaveCount(4);
  await expect(editor.getByLabel("Position de l'étape (%)")).toHaveValue("30");
  await editor.getByRole("checkbox", { name: "Rotation" }).check();
  const rot = editor.getByLabel("Rotation (°)");
  await rot.fill("15");
  await rot.press("Enter");

  // Rename: CSS name and references follow.
  const name = editor.getByLabel("Nom de l'animation");
  await name.fill("Entrée héro");
  await name.press("Enter");

  await p.getByTestId("mode-split").click();
  await expect(p.getByTestId("code-panel")).toContainText("animate-[sf-entree-hero_500ms");
  await waitSaved(p);

  // The export ships the keyframes in globals.css.
  const projectId = p.url().split("/").pop()!;
  const res = await p.request.get(`/api/projects/${projectId}/export?format=json`);
  const doc = await res.json();
  const def = doc.project.animations[0];
  expect(def.name).toBe("entree-hero");
  expect(def.keyframes.find((k: { offset: number }) => k.offset === 30).rotate).toBe(15);
});

test("interface is in French", async ({ page: p }) => {
  await newProject(p, "E2E Français");
  await expect(p.getByText("Aucun élément sélectionné")).toBeVisible();
  await expect(p.getByTestId("save-status")).toContainText(/Enregistr/);
  await expect(p.getByTestId("export")).toHaveText("Exporter");
});

test("new page from a preset, selection toolbar and right panel tabs", async ({ page: p }) => {
  await newProject(p, "E2E Pages faciles");
  await p.getByTestId("new-page").click();
  await p.getByTestId("preset-pricing").click();
  await p.getByTestId("create-page").click();
  await expect(p.getByTestId("page-tabs").getByRole("tab", { name: "Tarifs" })).toHaveAttribute("aria-selected", "true");
  await expect(p.locator("[data-sf-frame] h2", { hasText: "Questions fréquentes" })).toBeVisible();

  // Floating toolbar: duplicate then delete the selected heading.
  const h2 = p.locator("[data-sf-frame] h2", { hasText: "Questions fréquentes" });
  await h2.click();
  const bar = p.getByTestId("selection-toolbar");
  await bar.getByRole("button", { name: "Dupliquer" }).click();
  await expect(p.locator("[data-sf-frame] h2", { hasText: "Questions fréquentes" })).toHaveCount(2);
  await bar.getByRole("button", { name: "Supprimer" }).click();
  await expect(p.locator("[data-sf-frame] h2", { hasText: "Questions fréquentes" })).toHaveCount(1);

  // Layers live in the right panel.
  await p.getByTestId("tab-layers").click();
  await expect(p.getByTestId("layers")).toBeVisible();
});

test("Claude assistant: connection screen without a key", async ({ page: p }) => {
  await newProject(p, "E2E Claude");
  await p.getByTestId("open-assistant").click();
  const panel = p.getByTestId("assistant-panel");
  await expect(panel.getByText("Connecte Claude à ton site")).toBeVisible();
  await expect(panel.getByText(/claude mcp add studioflow/)).toBeVisible();
  await panel.getByTestId("api-key").fill("pas-une-cle");
  await panel.getByTestId("connect-claude").click();
  await expect(panel.getByRole("alert")).toContainText("sk-ant-");
});

test("linked components: shared styles, own texts, variants, detach", async ({ page: p }) => {
  await newProject(p, "E2E Composants");
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-button").click();
  await p.getByTestId("make-component").click();
  await p.getByTestId("component-name").fill("Bouton principal");
  await p.getByTestId("create-component").click();
  const section = p.getByTestId("component-section");
  await expect(section).toContainText("Bouton principal");
  await expect(section).toContainText("1 copie liée");

  // A second copy from "Mes composants".
  await p.getByTestId("add-panel").getByText("Bouton principal", { exact: true }).click();
  const buttons = p.locator("[data-sf-frame] button");
  await expect(buttons).toHaveCount(2);
  await expect(section).toContainText("2 copies liées");

  // Texts belong to each copy, styles are shared.
  const text = p.getByTestId("properties").getByLabel("Texte", { exact: true });
  await text.fill("Copie deux");
  await text.blur();
  await expect(buttons.nth(0)).toHaveText("Découvrir nos services");
  const radius = p.getByTestId("properties").getByLabel("Arrondi", { exact: true });
  await radius.fill("full");
  await radius.press("Enter");
  await expect.poll(() => buttons.nth(0).evaluate((el) => getComputedStyle(el).borderRadius)).toBe(await buttons.nth(1).evaluate((el) => getComputedStyle(el).borderRadius));

  // A variant changes only the copies that use it.
  await p.getByTestId("add-variant").click();
  await expect(p.getByTestId("variant-select")).toHaveValue(/var_/);
  await radius.fill("none");
  await radius.press("Enter");
  await expect(buttons.nth(1)).toHaveCSS("border-radius", "0px");
  await expect(buttons.nth(0)).not.toHaveCSS("border-radius", "0px");

  // Detach: the copy becomes independent.
  await p.getByTestId("detach-component").click();
  await expect(section).toHaveCount(0);
  await buttons.nth(0).click();
  await expect(p.getByTestId("component-section")).toContainText("1 copie liée");
});

test("design critique lists issues and sends fixes in build mode", async ({ page: p }) => {
  const modes: Array<{ mode: string; message: string }> = [];
  await p.route("**/api/ai/config", (r) => r.fulfill({ json: { configured: true, source: "file", hint: "sk-…abcd", model: "m", mcpCommand: "x" } }));
  await p.route("**/api/ai/chat", async (r) => {
    const body = JSON.parse(r.request().postData() ?? "{}");
    modes.push({ mode: body.mode, message: body.message ?? "" });
    const issues = [
      { priorite: "haute", page: "Home", titre: "Contraste insuffisant", detail: "Gris clair sur blanc.", correction: "Utiliser la couleur primaire." },
      { priorite: "basse", page: "Home", titre: "Footer serré", detail: "Peu d'espace.", correction: "Augmenter le padding." },
    ];
    const text = body.mode === "critique" ? `**Bilan** correct.\n\n\`\`\`critique\n${JSON.stringify(issues)}\n\`\`\`` : "Corrigé.";
    const lines = [{ type: "text", text }, { type: "done", history: [] }].map((l) => JSON.stringify(l)).join("\n");
    await r.fulfill({ body: `${lines}\n`, headers: { "content-type": "application/x-ndjson" } });
  });
  await newProject(p, "E2E Critique");
  await p.getByTestId("tab-assistant").click();
  await p.getByTestId("critique-page").click();
  await expect(p.getByTestId("critique-issue")).toHaveCount(2);
  await expect(p.getByTestId("chat-log")).not.toContainText("```");
  await p.getByTestId("critique-fix-all").click();
  await expect(p.getByText("Corrigé.")).toBeVisible();
  expect(modes.map((m) => m.mode)).toEqual(["critique", "build"]);
  expect(modes[0]!.message).toContain("page « Home »");
  expect(modes[1]!.message).toContain("Contraste insuffisant");
  expect(modes[1]!.message).not.toContain("Footer serré");
});

test("shared libraries: use a component from another project and pull its updates", async ({ page: p }) => {
  const suffix = Date.now() % 100000;
  await newProject(p, `E2E Bibliothèque ${suffix}`);
  const libUrl = p.url();
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-button").click();
  await p.getByTestId("make-component").click();
  await p.getByTestId("component-name").fill(`Bouton marque ${suffix}`);
  await p.getByTestId("create-component").click();
  await p.getByRole("button", { name: "Réglages du projet" }).first().click();
  await p.getByTestId("library-toggle").check();
  await p.keyboard.press("Escape");
  await waitSaved(p);

  await p.goto("/");
  await newProject(p, `E2E Site ${suffix}`);
  const siteUrl = p.url();
  await p.getByTestId("tab-add").click();
  const libItem = p.getByTestId("add-panel").locator("[data-testid^=library-component-]", { hasText: `Bouton marque ${suffix}` });
  await libItem.click();
  await expect(p.locator("[data-sf-frame] button")).toHaveText("Découvrir nos services");
  await expect(p.getByTestId("component-section")).toContainText(`Bouton marque ${suffix}`);
  await waitSaved(p);

  // The library changes its button…
  await p.goto(libUrl);
  await p.locator("[data-sf-frame] button").click();
  const radius = p.getByTestId("properties").getByLabel("Arrondi", { exact: true });
  await radius.fill("full");
  await radius.press("Enter");
  await waitSaved(p);

  // …the site offers the update and gets the new style.
  await p.goto(siteUrl);
  await p.getByTestId("tab-add").click();
  const update = p.locator("[data-testid^=library-update-]");
  await expect(update).toContainText("Mettre à jour (1)");
  await update.click();
  await expect(update).toHaveCount(0);
  await p.getByTestId("mode-code").click();
  await expect(p.getByTestId("code-panel")).toContainText("rounded-full");
});

test("code view and export in other languages (Vue, HTML + CSS…)", async ({ page: p }) => {
  await newProject(p, "E2E Langages");
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-button").click();
  await p.getByTestId("mode-code").click();
  const code = p.getByTestId("code-panel");
  await expect(code).toContainText("export default function");

  await p.getByTestId("code-target").selectOption("vue");
  await expect(code).toContainText("<template>");
  await expect(code).toContainText("Découvrir nos services");
  await expect(p.getByTestId("code-readonly")).toBeVisible();

  await p.getByTestId("code-target").selectOption("html-css");
  await expect(p.getByTestId("code-file")).toHaveText(["index.html", "styles/index.css", "styles/site.css"]);
  await p.getByTestId("code-file").nth(1).click();
  await expect(code).toContainText(".button {");

  // The export dialog follows the chosen language.
  await waitSaved(p);
  await p.getByTestId("export").click();
  await expect(p.getByTestId("export-target-html-css")).toHaveAttribute("aria-checked", "true");
  await expect(p.getByRole("dialog")).toContainText("styles/site.css");
  await p.getByTestId("export-target-svelte").click();
  await expect(p.getByRole("dialog")).toContainText("src/routes/+page.svelte");
  const [download] = await Promise.all([p.waitForEvent("download"), p.getByTestId("export-zip").click()]);
  expect(download.suggestedFilename()).toBe("e2e-langages-svelte.zip");

  // Back to the editable source format.
  await p.keyboard.press("Escape");
  await p.getByTestId("code-target").selectOption("react-tailwind");
  await expect(code).toContainText("export default function");
});

test("click interactions: ready-made blocks and the Au clic panel, live in the preview", async ({ page: p }) => {
  await newProject(p, "E2E Interactions");
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-tabs").click();
  await p.getByTestId("tpl-button").click();
  await p.getByTestId("tpl-paragraph").click();

  // Wire the button to toggle the paragraph from the panel.
  await p.locator("[data-sf-frame] button", { hasText: "Découvrir nos services" }).click();
  await p.getByTestId("tab-interactions").click();
  await p.getByTestId("click-action").selectOption("toggle");
  const paragraph = await p.getByTestId("click-target").locator("option", { hasText: "Texte" }).last().getAttribute("value");
  await p.getByTestId("click-target").selectOption(paragraph!);

  await p.getByTestId("mode-code").click();
  await expect(p.getByTestId("code-panel")).toContainText('data-sf-action="toggle" data-sf-target="text"');
  await expect(p.getByTestId("code-panel")).toContainText('id="text" hidden');

  await p.getByTestId("mode-preview").click();
  const f = p.frameLocator('iframe[title="Aperçu de la page"]');
  // Tabs: the second panel shows and the first hides.
  await expect(f.getByText("Composez vos pages visuellement")).toBeVisible();
  await expect(f.getByText("synchronisé avec le design")).toBeHidden();
  await f.getByRole("button", { name: "Code", exact: true }).click();
  await expect(f.getByText("synchronisé avec le design")).toBeVisible();
  await expect(f.getByText("Composez vos pages visuellement")).toBeHidden();
  await expect(f.getByRole("button", { name: "Code", exact: true })).toHaveAttribute("aria-selected", "true");
  // Toggle wired in the panel.
  const text = f.locator("#text");
  await expect(text).toBeHidden();
  await f.getByRole("button", { name: "Découvrir nos services" }).click();
  await expect(text).toBeVisible();
  await expect(f.getByRole("button", { name: "Découvrir nos services" })).toHaveAttribute("aria-expanded", "true");
  await f.getByRole("button", { name: "Découvrir nos services" }).click();
  await expect(text).toBeHidden();
});

test("site templates and 3D scenes", async ({ page: p }) => {
  // A whole site from a template: pages, texts and navigation.
  await p.goto("/");
  await p.getByTestId("new-project-name").fill("E2E Bistrot");
  await p.getByTestId("site-template-restaurant").click();
  await expect(p.getByTestId("editor")).toBeVisible();
  await expect(p.locator("[data-sf-frame]")).toContainText("Une cuisine de saison");
  await expect(p.locator("[data-sf-frame]").getByRole("link", { name: "La carte", exact: true })).toHaveAttribute("href", "/carte");

  // A 3D scene: drawn on the canvas, settings in the panel, live in the preview (code: unit tests).
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-scene-3d").click();
  await expect(p.locator("[data-sf-frame] canvas")).toHaveCount(1);
  await p.locator('[data-sf-frame] [data-sf-type="container"]').filter({ has: p.locator("canvas") }).last().click({ position: { x: 10, y: 10 } });
  await p.getByTestId("scene-shape").selectOption("knot");
  await expect(p.getByTestId("scene-shape")).toHaveValue("knot");
  await p.getByTestId("mode-preview").click();
  const f = p.frameLocator('iframe[title="Aperçu de la page"]');
  await expect(f.locator("canvas[data-sf-3d-canvas]")).toHaveCount(1, { timeout: 10_000 });

  // Save the project as a template and start a new one from it.
  await waitSaved(p);
  await p.goto("/");
  const card = p.getByTestId("project-card").filter({ hasText: "E2E Bistrot" }).locator("..");
  await card.hover();
  await card.getByRole("button", { name: /Actions pour/ }).click();
  await p.getByRole("menuitem", { name: "Enregistrer comme modèle" }).click();
  await expect(p.getByTestId("user-template")).toHaveCount(1);
  await p.getByTestId("user-template").click();
  await expect(p.getByTestId("editor")).toBeVisible();
  await expect(p.locator("[data-sf-frame]")).toContainText("Une cuisine de saison");
});

test("preview fits the panel, mobile menu, form answers", async ({ page: p, browser }) => {
  await newProject(p, "E2E Formulaire");
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-navbar").click();
  await p.getByTestId("tpl-contact").click();

  // Desktop width wider than the panel: the page is scaled down, not cut off.
  await p.setViewportSize({ width: 1100, height: 900 });
  await p.getByTestId("mode-preview").click();
  const iframe = p.locator('iframe[title="Aperçu de la page"]');
  await expect(iframe).toHaveAttribute("data-scale", /^0\./);
  const panel = (await p.getByTestId("preview").boundingBox())!;
  const frame = (await iframe.boundingBox())!;
  expect(frame.x + frame.width).toBeLessThanOrEqual(panel.x + panel.width + 1);
  await expect(p.getByTestId("preview")).toContainText("réduit à");

  // Mobile: links move into the ☰ menu, opened on click.
  await p.setViewportSize({ width: 1600, height: 950 });
  await p.getByRole("radio", { name: "Mobile" }).click();
  const f = p.frameLocator('iframe[title="Aperçu de la page"]');
  await expect(f.locator("#menu-mobile")).toBeHidden();
  await f.getByRole("button", { name: "Ouvrir le menu" }).click();
  await expect(f.locator("#menu-mobile")).toBeVisible();
  await expect(f.locator("#menu-mobile").getByRole("link", { name: "Tarifs" })).toBeVisible();

  // The form sends its answers to StudioFlow.
  await p.getByTestId("mode-design").click();
  await p.getByRole("radio", { name: "Desktop", exact: true }).click();
  await p.locator("[data-sf-frame] textarea").click();
  await p.keyboard.press("Escape");
  await p.keyboard.press("Escape");
  await p.getByRole("radio", { name: "StudioFlow" }).click();
  await expect(p.getByLabel("Nom du formulaire")).toHaveValue("formulaire");
  await waitSaved(p);
  const id = p.url().split("/editor/")[1]!;

  // A visitor of the published site (another origin, no session) sends the form.
  const visitor = await browser.newContext();
  const res = await visitor.request.post(`/api/f/${id}?form=formulaire`, {
    form: { name: "Jeanne", email: "jeanne@exemple.com", message: "Bonjour !" },
    headers: { Origin: "https://mon-site.example", Referer: "https://mon-site.example/contact" },
  });
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("Retour au site");
  const spam = await visitor.request.post(`/api/f/${id}`, { form: { name: "bot", _gotcha: "x" } });
  expect(spam.status()).toBe(200);
  await visitor.close();

  await p.getByTestId("form-answers").click();
  await expect(p.getByTestId("submission")).toHaveCount(1);
  await expect(p.getByTestId("submission")).toContainText("Jeanne");
  await expect(p.getByTestId("submission")).toContainText("https://mon-site.example/contact");
});

/** Needs an SFTP test server: STUDIOFLOW_TEST_SFTP=host:port:user:password:homedir (see docs/HOMELAB.md). */
const sftp = process.env.STUDIOFLOW_TEST_SFTP?.split(":");
test("publish the site over SFTP", async ({ page: p }) => {
  test.skip(!sftp, "STUDIOFLOW_TEST_SFTP non défini");
  const [host, port, user, password, home] = sftp!;
  await newProject(p, "E2E Publication");
  await p.getByTestId("tab-add").click();
  await p.getByTestId("tpl-hero-centered").click();
  await waitSaved(p);
  await p.getByTestId("publish").click();
  await p.getByTestId("sftp-host").fill(host!);
  await p.getByTestId("sftp-port").fill(port!);
  await p.getByTestId("sftp-user").fill(user!);
  await p.getByTestId("sftp-password").fill(password!);
  await p.getByTestId("sftp-dir").fill("www-e2e");
  await p.getByTestId("sftp-save").click();
  await expect(p.getByTestId("publish-message")).toContainText("Empreinte du serveur enregistrée");
  await p.getByTestId("publish-run").click();
  await expect(p.getByTestId("publish-message")).toContainText("Site publié");
  await expect(p.getByTestId("publish-last")).toContainText("Dernière publication");
  const { readFile } = await import("node:fs/promises");
  expect(await readFile(`${home}/www-e2e/index.html`, "utf8")).toContain("Créez des sites remarquables");
});
