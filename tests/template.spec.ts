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
  await page.locator("#theme").click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.goto("./");
  const library = await exportLibrary(page);
  expect(library.progress[0].state.settings.dark).toBe(true);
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

import { fresh } from "../src/lib/study";
import type { Page } from "@playwright/test";
async function exportLibrary(page: Page) {
  const event = page.waitForEvent("download");
  await page.locator("#backup-save").click();
  return JSON.parse(readFileSync(await (await event).path(), "utf8"));
}
async function chooseBackup(page: Page, data: unknown) {
  await page.locator("#backup-file").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
}
test("move installed packs, schedules, preferences and retained history to another profile", async ({
  page,
  browser,
}) => {
  const sample = await decode(
    new Blob([readFileSync("dist/library/sample.careerprep")]),
  );
  await page.goto("./");
  for (const id of [sample.id, "additional"]) {
    await page.locator("#file").setInputFiles({
      name: "track.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...sample, id })),
    });
    await page.locator("#install").click();
    await expect(page.locator("#message")).toContainText("Installed");
  }
  const state = {
    ...fresh(),
    completedLessonIds: [sample.lessons[0].id],
    completedLabIds: [sample.labs[0].id],
    settings: { dark: true },
    attempts: [
      {
        questionId: sample.questions.find((q) => q.type !== "scenario")!.id,
        timestamp: 100,
        mode: "lesson",
        result: true,
      },
    ],
    reviewRecords: [
      { cardId: sample.flashcards[0].id, dueAt: 123456, rating: "Good" },
    ],
  };
  await page.evaluate(
    ({ id, state, builtin, empty }) => {
      localStorage.setItem(
        "careerprep.pack." + id + ".v1",
        JSON.stringify(state),
      );
      localStorage.setItem("careerprep.pack.removed.v1", JSON.stringify(state));
      localStorage.setItem(
        "careerprep." + builtin + ".v1",
        JSON.stringify(empty),
      );
      localStorage.setItem("another-app", "secret");
    },
    { id: sample.id, state, builtin: tracks[0] ?? "previous", empty: fresh() },
  );
  const data = await exportLibrary(page);
  expect(data.packs).toHaveLength(2);
  expect(data.progress).toHaveLength(3);
  expect(JSON.stringify(data)).not.toContain("secret");
  const other = await browser.newPage();
  try {
    await other.goto(page.url());
    await chooseBackup(other, data);
    await expect(other.locator("#backup-summary")).toContainText("Packs 2");
    await other.locator("#backup-cancel").click();
    await expect(other.locator("#installed a")).toHaveCount(0);
    await chooseBackup(other, data);
    other.on("dialog", (d) => d.accept());
    await other.locator("#backup-restore").click();
    await expect(other.locator("#backup-message")).toContainText(
      "Library restored",
    );
    await other.reload();
    await expect(other.locator("#installed a")).toHaveCount(2);
    const copy = await exportLibrary(other);
    expect(copy.packs).toEqual(data.packs);
    expect(copy.progress).toEqual(expect.arrayContaining(data.progress));
    await other.locator('#installed a[href$="id=' + sample.id + '"]').click();
    await expect(other.locator(".hero")).toContainText("1 / 1");
    await expect(other.locator("html")).toHaveClass(/dark/);
  } finally {
    await other.close();
  }
});
test("restore detects stale previews, rolls back on quota errors and preserves unrelated data", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator("#file").setInputFiles("dist/library/sample.careerprep");
  await page.locator("#install").click();
  await expect(page.locator("#installed a")).toBeVisible();
  const original = await exportLibrary(page);
  const state = fresh();
  const data = {
    ...original,
    packs: [{ ...original.packs[0], id: "new-track" }],
    progress: [
      { track: "pack.new-track", state },
      { track: "pack.removed", state },
    ],
  };
  await chooseBackup(page, { ...data, version: 999 });
  await expect(page.locator("#backup-message")).toContainText("Cannot restore");
  await chooseBackup(page, data);
  await expect(page.locator("#backup-review")).toBeVisible();
  const dark = { ...state, settings: { dark: true } };
  await page.evaluate(
    (value) =>
      localStorage.setItem(
        "careerprep.pack.new-track.v1",
        JSON.stringify(value),
      ),
    dark,
  );
  page.on("dialog", (d) => d.accept());
  await page.locator("#backup-restore").click();
  await expect(page.locator("#backup-message")).toContainText(
    "Progress changed",
  );
  await chooseBackup(page, data);
  await expect(page.locator("#backup-items")).toContainText("Replace progress");
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "careerprep.pack.removed.v1")
        throw new DOMException("Full", "QuotaExceededError");
      write.call(this, k, v);
    };
  });
  await page.locator("#backup-restore").click();
  await expect(page.locator("#backup-message")).toContainText("Restore failed");
  await page.reload();
  const after = await exportLibrary(page);
  expect(after.packs).toEqual(original.packs);
  expect(after.progress).toEqual([{ track: "pack.new-track", state: dark }]);
  await chooseBackup(page, data);
  await page.locator("#backup-restore").click();
  await expect(page.locator("#backup-message")).toContainText(
    "Library restored",
  );
  await expect(page.locator("#installed a")).toHaveCount(2);
});

test("mobile restore confirms before replacing an installed version", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("./");
  await page.getByRole("link", { name: "Back up or restore" }).click();
  await page.locator("#backup-save").click();
  await expect(page.locator("#backup-message")).toContainText(
    "No installed packs",
  );
  await page.locator("#file").setInputFiles("dist/library/sample.careerprep");
  await page.locator("#install").click();
  await expect(page.locator("#installed a")).toBeVisible();
  const data = await exportLibrary(page);
  data.packs[0].version = 2;
  data.packs[0].name = "Restored version";
  await chooseBackup(page, data);
  await expect(page.locator("#backup-items")).toContainText(
    "Replace v1 with v2",
  );
  expect(
    await page
      .locator("#backup")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  page.once("dialog", (d) => d.dismiss());
  await page.locator("#backup-restore").click();
  await expect(page.locator("#installed")).not.toContainText(
    "Restored version",
  );
  page.once("dialog", (d) => d.accept());
  await page.locator("#backup-restore").click();
  await expect(page.locator("#installed")).toContainText("Restored version");
  await page.reload();
  await expect(page.locator("#installed a")).toHaveCount(1);
  await expect(page.locator("#installed")).toContainText("Restored version");
});
