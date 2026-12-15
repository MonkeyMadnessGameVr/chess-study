import { test, expect } from "@playwright/test";
import { tap, open } from "./helpers";

test.use({ serviceWorkers: "allow" });

test("static host: isolates, caches one engine and plays offline", async ({
  page,
  context,
  browserName,
}) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (!/^(http:\/\/127\.0\.0\.1|blob:|data:)/.test(r.url()))
      external.push(r.url());
  });
  await page.goto("./");
  await expect(page.locator("#offline")).toHaveText("Ready for offline use");
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  const engines = await page.evaluate(async () => {
    const found: string[] = [];
    for (const key of await caches.keys())
      for (const r of await (await caches.open(key)).keys())
        if (r.url.endsWith(".wasm")) found.push(r.url.split("/").pop()!);
    return found.sort();
  });
  expect(engines).toEqual(["stockfish-19-lite-single.wasm", "stockfish-19.wasm"]);
  await page.locator("#preset").selectOption("Instant");
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#preset")).toHaveValue("Instant");
  await expect(page.locator("cg-board piece")).toHaveCount(32);
  // Every piece graphic must come from the cache.
  expect(
    await page.evaluate(async () => {
      const urls = [...document.querySelectorAll("cg-board piece")].map(
        (p) => getComputedStyle(p).backgroundImage.slice(5, -2),
      );
      return (await Promise.all(urls.map((u) => fetch(u)))).every((r) => r.ok);
    }),
  ).toBe(true);
  await page.locator("#start").click();
  await expect(page.locator("#state")).toContainText("Your move");
  await expect(page.locator("#engineStatus")).toContainText("stockfish-19 ·");
  await tap(page, "e7");
  await expect(page.locator("square.move-dest")).toHaveCount(2);
  await tap(page, "e5");
  await expect(page.locator("#history")).toContainText("e5");
  await expect(page.locator("#history tr")).toHaveCount(2);
  await expect(page.locator("#state")).toContainText("Your move");
  await expect(page.locator("#pvLine")).not.toContainText("N/A");
  await page.locator("#undo").click();
  await expect(page.locator("#history tr")).toHaveCount(1);
  await open(page, "Debugging");
  const dl = page.waitForEvent("download");
  await page.locator("#download").click();
  expect((await dl).suggestedFilename()).toContain("logs");
  // Only Chromium lets a test read the clipboard back.
  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.locator("[data-copy=report]").click();
    const report = await page.evaluate(async () =>
      JSON.parse(await navigator.clipboard.readText()),
    );
    expect(report.uci.length).toBe(1);
    expect(report.offline).toBe("Ready for offline use");
    expect(report.lastSearchCommand).toBe("go movetime 250");
  }
  expect(external).toEqual([]);
  await page.locator("#reset").click();
  await expect(page.locator("#state")).toHaveText("Ready to start");
  await page.locator("#restart").click();
  await expect(page.locator("#state")).toContainText("Your move");
  // A second engine build chosen offline falls back to the cached lite one.
  await page.locator("#build").selectOption("lite");
  await page.locator("#restart").click();
  await expect(page.locator("#state")).toContainText("Your move");
  await expect(page.locator("#engineStatus")).toContainText("lite-single");
});
