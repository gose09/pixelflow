import { expect, test } from "@playwright/test";

// Turns accounts on for the shared server: keep this file last alphabetically.
test("create the admin, then add users from the Utilisateurs page", async ({ page: p, browser }) => {
  await p.goto("/utilisateurs");
  await expect(p.getByTestId("users-local")).toBeVisible();
  await p.getByTestId("users-setup").click();

  await p.getByTestId("setup-name").fill("Marie Admin");
  await p.getByTestId("setup-username").fill("marie");
  await p.getByTestId("setup-password").fill("motdepasse-admin");
  await p.getByTestId("setup-confirm").fill("motdepasse-admin");
  await p.getByRole("button", { name: "Créer le compte" }).click();

  await expect(p).toHaveURL(/\/utilisateurs\?bienvenue=1/);
  await expect(p.getByTestId("users-welcome")).toBeVisible();
  await p.getByTestId("user-name").fill("Paul Éditeur");
  await p.getByTestId("user-username").fill("paul");
  await p.getByTestId("user-password").fill("motdepasse-paul");
  await p.getByTestId("add-user").click();
  await expect(p.getByTestId("user-notice")).toContainText("paul");
  await expect(p.getByTestId("users-list")).toContainText("@paul");

  // Invitation link: the invited person picks their own credentials; the link works once.
  await p.getByTestId("invite-for").fill("Léa");
  await p.getByTestId("create-invite").click();
  const link = await p.getByTestId("invite-link").inputValue();
  expect(link).toMatch(/\/invitation\/[A-Za-z0-9_-]{32}$/);
  await expect(p.getByTestId("invites-list")).toContainText("Léa");
  const guest = await browser.newContext();
  const g = await guest.newPage();
  await g.goto(link);
  await expect(g.getByTestId("invite-name")).toHaveValue("Léa");
  await g.getByTestId("invite-username").fill("lea");
  await g.getByTestId("invite-password").fill("motdepasse-lea");
  await g.getByTestId("invite-confirm").fill("motdepasse-lea");
  await g.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(g.getByTestId("new-project-name")).toBeVisible();
  await guest.close();
  const other = await browser.newContext();
  const o = await other.newPage();
  await o.goto(link);
  await expect(o.getByText("Invitation expirée")).toBeVisible();
  await other.close();
  await p.reload();
  await expect(p.getByTestId("users-list")).toContainText("@lea");
  await expect(p.getByTestId("invites-list")).toHaveCount(0);

  await p.goto("/");
  await expect(p.getByTestId("users-link")).toBeVisible();

  // The new user signs in and sees the team read-only.
  const ctx = await browser.newContext();
  const q = await ctx.newPage();
  await q.goto("/login");
  await q.getByTestId("login-username").fill("paul");
  await q.getByTestId("login-password").fill("motdepasse-paul");
  await q.getByRole("button", { name: "Se connecter" }).click();
  await q.waitForURL((u) => !u.pathname.startsWith("/login"));
  await q.goto("/utilisateurs");
  await expect(q.getByTestId("users-list")).toContainText("@marie");
  await expect(q.getByTestId("add-user")).toHaveCount(0);
  await ctx.close();
});

test("clients see only the projects shared with them, live", async ({ page: p, browser }) => {
  await p.goto("/login");
  await p.getByTestId("login-username").fill("marie");
  await p.getByTestId("login-password").fill("motdepasse-admin");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"));

  const created = await p.request.post("/api/projects", { data: { name: "Site de Claire", template: "restaurant" } });
  const project = (await created.json()) as { id: string };
  const other = (await (await p.request.post("/api/projects", { data: { name: "Projet interne" } })).json()) as { id: string };
  expect((await p.request.post("/api/users", { data: { name: "Claire Cliente", username: "claire", password: "motdepasse-claire", role: "client" } })).status()).toBe(201);

  // Share it from the dashboard, as "watch live".
  await p.goto("/");
  const card = p.getByTestId("project-card").filter({ hasText: "Site de Claire" }).locator("..");
  await card.hover();
  await card.getByRole("button", { name: /Actions pour/ }).click();
  await p.getByRole("menuitem", { name: "Partager…" }).click();
  await p.getByTestId("share-claire").selectOption("viewer");
  await expect(p.getByTestId("share-claire")).toHaveValue("viewer");
  await p.keyboard.press("Escape");

  // The client signs in: one site, read-only, live.
  const ctx = await browser.newContext();
  const c = await ctx.newPage();
  await c.goto("/login");
  await c.getByTestId("login-username").fill("claire");
  await c.getByTestId("login-password").fill("motdepasse-claire");
  await c.getByRole("button", { name: "Se connecter" }).click();
  await c.waitForURL((u) => !u.pathname.startsWith("/login"));
  await expect(c.getByTestId("project-card")).toHaveCount(1);
  await expect(c.getByTestId("project-card")).toContainText("Site de Claire");
  await expect(c.getByTestId("new-project-name")).toHaveCount(0);
  await expect(c.getByTestId("users-link")).toHaveCount(0);

  await c.goto(`/editor/${project.id}`);
  await expect(c).toHaveURL(new RegExp(`/voir/${project.id}$`));
  await expect(c.getByTestId("live-status")).toContainText("En direct");
  const site = c.frameLocator("iframe");
  await expect(site.getByText("Une cuisine de saison").first()).toBeVisible();

  // Forbidden: other projects, team pages, writing.
  expect((await c.request.get(`/api/projects/${other.id}`)).status()).toBe(404);
  expect((await c.request.put(`/api/projects/${project.id}`, { data: { project: { id: project.id } } })).status()).toBe(403);
  expect((await c.request.get("/api/invites")).status()).toBe(403);
  await c.goto("/utilisateurs");
  await expect(c).toHaveURL(/\/$/);
  await c.goto(`/voir/${project.id}`);
  await expect(c.getByTestId("live-status")).toContainText("En direct");

  // The team saves a change: the client's page updates by itself.
  const doc = await (await p.request.get(`/api/projects/${project.id}`)).json();
  const home = doc.pages.find((pg: { isHome: boolean }) => pg.isHome);
  const heading = Object.values(home.nodes as Record<string, { type: string; props: { text?: string } }>).find((n) => n.type === "heading")!;
  heading.props.text = "Nouveau menu d’hiver";
  const saved = await p.request.put(`/api/projects/${project.id}`, { data: { project: doc, expectedUpdatedAt: doc.updatedAt } });
  expect(saved.status()).toBe(200);
  await expect(site.getByText("Nouveau menu d’hiver")).toBeVisible({ timeout: 10_000 });
  await ctx.close();
});

test("public preview link: no account, live, revocable", async ({ page: p, browser }) => {
  await p.goto("/login");
  await p.getByTestId("login-username").fill("marie");
  await p.getByTestId("login-password").fill("motdepasse-admin");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"));
  const project = (await (await p.request.post("/api/projects", { data: { name: "Maquette prospect", template: "portfolio" } })).json()) as { id: string };

  await p.goto(`/editor/${project.id}`);
  await p.getByTestId("share-open").click();
  await p.getByLabel("Pour qui est ce lien").fill("Prospect");
  await p.getByTestId("public-link-create").click();
  await expect(p.getByTestId("public-link")).toHaveCount(1);
  const url = await p.getByTestId("public-link").getByRole("textbox").inputValue();
  expect(url).toMatch(/\/p\/[A-Za-z0-9_-]{32}$/);

  // Someone without an account opens it.
  const ctx = await browser.newContext();
  const v = await ctx.newPage();
  await v.goto(url);
  await expect(v.getByTestId("public-badge")).toBeVisible();
  await expect(v.getByTestId("live-status")).toContainText("En direct");
  await expect(v.getByTestId("live-answers")).toHaveCount(0);
  const token = url.split("/p/")[1]!;
  expect((await v.request.get(`/api/projects/${project.id}`)).status()).toBe(401);
  expect((await v.request.post(`/api/public/${token}`, { data: {} })).status()).toBe(405);

  // Live: a save shows up without reloading.
  const doc = await (await p.request.get(`/api/projects/${project.id}`)).json();
  const home = doc.pages.find((pg: { isHome: boolean }) => pg.isHome);
  const heading = Object.values(home.nodes as Record<string, { type: string; props: { text?: string } }>).find((n) => n.type === "heading")!;
  heading.props.text = "Version 2 pour le prospect";
  expect((await p.request.put(`/api/projects/${project.id}`, { data: { project: doc, expectedUpdatedAt: doc.updatedAt } })).status()).toBe(200);
  await expect(v.frameLocator("iframe").getByText("Version 2 pour le prospect")).toBeVisible({ timeout: 10_000 });

  // Revoked: the link no longer works.
  await p.getByTestId("public-link-revoke").click();
  await expect(p.getByTestId("public-link")).toHaveCount(0);
  await v.reload();
  await expect(v.getByText("Ce lien d’aperçu n’est plus valable")).toBeVisible();
  await ctx.close();
});
