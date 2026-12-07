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
  await p.getByTestId("tab-components").click();
  await p.getByTestId("tpl-button").click();
  const button = p.locator("[data-sf-frame] button");
  await expect(button).toHaveText("Découvrir nos services");

  // Edit the text from the properties panel.
  const text = p.getByTestId("properties").getByLabel("Text", { exact: true });
  await text.fill("Nous contacter");
  await text.blur();
  await expect(button).toHaveText("Nous contacter");

  // Change the radius through a token.
  const radius = p.getByTestId("properties").getByLabel("Radius", { exact: true });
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
  await p.getByTestId("tab-components").click();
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
  await expect(p.getByTestId("code-panel").getByRole("status")).toContainText("Line");
  await expect(h1).toHaveText("Bonjour depuis le code");

  // Out-of-scope code is preserved and the canvas is paused.
  await setCode(p, page(`{["a", "b"].map((x) => <p key={x}>{x}</p>)}`));
  await expect(p.getByText("Visual sync paused")).toBeVisible();
  await expect(p.getByTestId("code-panel")).toContainText(".map(");
  await p.getByRole("button", { name: "Discard code & resume" }).click();
  await expect(p.getByText("Visual sync paused")).toHaveCount(0);
  await expect(h1).toHaveText("Bonjour depuis le code");
});

test("responsive overrides generate max-* variants", async ({ page: p }) => {
  await newProject(p, "E2E Responsive");
  await p.getByTestId("tab-components").click();
  await p.getByTestId("tpl-grid").click();
  await p.getByRole("radio", { name: "Mobile" }).click();
  const gap = p.getByTestId("properties").getByLabel("gap");
  await gap.fill("8");
  await gap.press("Enter");
  await p.getByTestId("mode-code").click();
  await expect(p.getByTestId("code-panel")).toContainText("max-md:gap-2");
  await expect(p.getByTestId("code-panel")).toContainText("max-md:grid-cols-1");
});

test("pages, SEO and export report", async ({ page: p }) => {
  await newProject(p, "E2E Pages");
  await p.getByTestId("tab-pages").click();
  p.once("dialog", (d) => d.accept("À propos"));
  await p.getByTestId("add-page").click();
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
  await p.getByTestId("tab-components").click();
  await p.getByTestId("tpl-cta").click();
  await p.getByTestId("mode-preview").click();
  const frame = p.locator('iframe[title="Page preview"]');
  await expect(frame).toHaveAttribute("sandbox", "allow-scripts");
  const h2 = p.frameLocator('iframe[title="Page preview"]').locator("h2");
  await expect(h2).toHaveText("Prêt à vous lancer ?");
  // Tailwind compiled the generated classes inside the sandbox.
  await expect(h2).toHaveCSS("color", "rgb(255, 255, 255)");
});
