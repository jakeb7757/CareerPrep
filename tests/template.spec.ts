import { test, expect } from "@playwright/test";
import { readdirSync } from "node:fs";
const tracks = readdirSync("src/content/tracks", { withFileTypes: true })
  .filter((f) => f.isDirectory())
  .map((f) => f.name);
test("home reflects the installed tracks", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByText("Generate prompt")).toBeVisible();
  const sample = page.waitForEvent("download");
  await page.getByText("Download a sample pack").click();
  await page.locator("#file").setInputFiles(await (await sample).path());
  await expect(page.locator("#review")).toBeVisible();
  await expect(page.locator(".grid a.button")).toHaveCount(tracks.length);
});
for (const id of tracks)
  test("study flow · " + id, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await page.goto("./" + id + "/");
    await page.locator(".hero a").click();
    await page.locator("[data-complete]").click();
    await page.reload();
    await expect(page.locator("[data-complete]")).toContainText("Completed");
    await page.locator("#choices input").first().check();
    await page.locator("#submit").click();
    await expect(page.locator("#feedback")).toContainText("selected");
    await page.goto("./" + id + "/interview/?mode=benchmark");
    await page.getByText("Start interview").click();
    await expect(page.locator("#feedback")).toBeEmpty();
    await page.getByRole("checkbox").check();
    await page.locator("#submit").click();
    await page.getByText("Mostly complete", { exact: false }).click();
    await page.goto("./" + id + "/progress/");
    await expect(page.locator("#targets")).toContainText("Self-rated 4/5");
    for (const other of tracks.filter((t) => t !== id)) {
      await page.goto("./" + other + "/");
      await expect(page.locator(".count").first()).toContainText("0 /");
    }
  });
test("prompt generator is local and includes preferences", async ({ page }) => {
  await page.goto("./");
  await page.getByLabel("Job description").fill("Coordinate a festival");
  await page.getByLabel("Existing skills").fill("Calendars");
  await page.getByLabel("Interview date").fill("2030-02-01");
  await page.getByLabel("Technical depth").selectOption("Advanced");
  await page.getByText("Generate prompt").click();
  for (const value of [
    "Coordinate a festival",
    "Advanced",
    "2030-02-01",
    "Calendars",
    "manifest.json",
    "correctOptionIds",
  ])
    expect(await page.locator("#prompt").inputValue()).toContain(value);
  await page.reload();
  await expect(page.getByLabel("Job description")).toHaveValue("");
});
test("install, study, export and restore the sample pack", async ({ page }) => {
  page.on("pageerror", (e) => console.log(e.message));
  await page.goto("./");
  await page.locator("#file").setInputFiles("dist/library/sample.careerprep");
  await expect(page.locator("#review")).toBeVisible();
  await page.locator("#install").click();
  await page.locator("#installed a").click();
  await page.locator(".hero a").click();
  await page.locator("[data-complete]").click();
  await page.locator("#choices input").first().check();
  await page.locator("#submit").click();
  await expect(page.locator("#feedback")).toContainText("selected");
  await page.getByRole("link", { name: "Flashcards" }).click();
  await page.locator("#reveal").click();
  await page.getByText("Good · 3 days").click();
  await page.getByRole("link", { name: "Labs", exact: true }).click();
  await page.getByText("Rewrite a handoff").click();
  await page.locator("[data-complete]").click();
  await page.getByRole("link", { name: "Interview", exact: true }).click();
  await page.getByText("Start interview").click();
  await expect(page.locator("#feedback")).toBeEmpty();
  await page.getByRole("checkbox").check();
  await page.locator("#submit").click();
  await page.getByText("Mostly complete", { exact: false }).click();
  await page.getByRole("link", { name: "Progress", exact: true }).click();
  await expect(page.locator("#targets")).toContainText("4/5");
  await expect(page.locator("#targets")).toContainText("1 / 1");
  await expect(page.locator("#scores")).toContainText("1 tried");
  await page.goto("./");
  const dl = page.waitForEvent("download");
  await page.getByText("Export pack").first().click();
  const path = await (await dl).path();
  page.on("dialog", (d) => d.accept());
  await page.getByText("Remove", { exact: true }).click();
  await expect(page.locator("#installed a")).toHaveCount(0);
  await page.locator("#file").setInputFiles(path);
  await page.locator("#install").click();
  await expect(page.locator("#installed a")).toBeVisible();
  await page.reload();
  await page.locator("#installed a").click();
  await expect(page.locator(".hero")).toContainText("1 / 1");
});
import { decode } from "../src/lib/pack";
import { readFileSync } from "node:fs";
test("JSON updates preserve progress and untrusted Markdown cannot load active content", async ({
  page,
}) => {
  const p = await decode(
    new Blob([readFileSync("dist/library/sample.careerprep")]),
  );
  p.id = "local-sample";
  p.lessons[0].body =
    '<img src="https://example.org/private"> ![remote](https://example.org/a) [bad](javascript:alert(1))';
  await page.goto("./");
  async function preview(input: unknown) {
    await page.locator("#file").setInputFiles({
      name: "study.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(input)),
    });
  }
  await preview(p);
  await page.locator("#install").click();
  await page.locator("#installed a").click();
  await page.locator(".hero a").click();
  await expect(
    page.locator('article img, article script, article a[href^="javascript:"]'),
  ).toHaveCount(0);
  await page.locator("[data-complete]").click();
  await page.goto("./");
  await preview({ ...p, benchmarkLessons: ["missing"] });
  await expect(page.locator("#message")).toContainText("Unknown lesson");
  await preview(p);
  await expect(page.locator("#message")).toContainText("Already installed");
  await preview({ ...p, version: 2, name: "Updated role" });
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByText("Update track", { exact: true }).click();
  await expect(page.locator("#installed")).toContainText("Updated role");
  await page.locator("#installed a").click();
  await expect(page.locator(".hero")).toContainText("1 / 1");
});
for (const track of tracks)
  test("built-in export · " + track, async ({ page }) => {
    await page.goto("./");
    const event = page.waitForEvent("download");
    await page.locator('[data-builtin="' + track + '"]').click();
    const path = await (await event).path();
    await page.locator("#file").setInputFiles(path);
    await page.locator("#install").click();
    await page.locator("#installed a").click();
    await expect(page.locator(".hero")).toContainText("Start lesson");
  });
