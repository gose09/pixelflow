import { expect, test } from "@playwright/test";

test("publishes a desktop release and serves the update feed", async ({ page, request }) => {
  const version = `0.0.${Date.now() % 100000}`;
  await page.goto("/");
  await page.getByTestId("downloads-link").click();
  await expect(page.getByTestId("publish-release")).toBeVisible();
  await page.getByTestId("release-files").setInputFiles([
    { name: `StudioFlow-Setup-${version}.exe`, mimeType: "application/octet-stream", buffer: Buffer.from("MZ fake installer") },
    { name: "latest.yml", mimeType: "text/yaml", buffer: Buffer.from(`version: ${version}\npath: StudioFlow-Setup-${version}.exe\n`) },
  ]);
  await expect(page.getByTestId("release-version")).toHaveValue(version);
  await page.getByTestId("release-notes").fill("Première version de test");
  await page.getByTestId("release-publish").click();
  await expect(page.getByTestId("latest-release")).toContainText(`Version ${version}`);
  await expect(page.getByTestId("download-windows")).toHaveAttribute("href", `/api/desktop/updates/StudioFlow-Setup-${version}.exe`);

  const feed = await request.get("/api/desktop/updates/latest.yml");
  expect(await feed.text()).toContain(`version: ${version}`);
  const bad = await request.put(`/api/desktop/releases/${version}/files/..%2Fevil.exe`, { data: "x" });
  expect(bad.status()).toBe(400);
});
