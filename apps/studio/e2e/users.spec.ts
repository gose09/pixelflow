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
