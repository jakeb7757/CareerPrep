import { test, expect } from "@playwright/test";
import { readdirSync } from "node:fs";
const tracks = readdirSync("src/content/tracks", { withFileTypes: true })
  .filter((f) => f.isDirectory())
  .map((f) => f.name);
test("home reflects the installed tracks", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#prompt")).toContainText("CONTENT_GENERATION.md");
  await expect(page.locator("a.button")).toHaveCount(tracks.length);
  if (!tracks.length)
    await expect(page.locator("h1")).toContainText("first study track");
});
for (const id of tracks)
  test("study flow · " + id, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await page.goto("/" + id + "/");
    await page.locator(".hero a").click();
    await page.locator("[data-complete]").click();
    await page.reload();
    await expect(page.locator("[data-complete]")).toContainText("Completed");
    await page.locator("#choices input").first().check();
    await page.locator("#submit").click();
    await expect(page.locator("#feedback")).toContainText("selected");
    await page.goto("/" + id + "/interview/?mode=benchmark");
    await page.getByText("Start interview").click();
    await expect(page.locator("#feedback")).toBeEmpty();
    await page.getByRole("checkbox").check();
    await page.locator("#submit").click();
    await page.getByText("Mostly complete", { exact: false }).click();
    await page.goto("/" + id + "/progress/");
    await expect(page.locator("#targets")).toContainText("Self-rated 4/5");
    for (const other of tracks.filter((t) => t !== id)) {
      await page.goto("/" + other + "/");
      await expect(page.locator(".count").first()).toContainText("0 /");
    }
  });
