import { test, expect } from "@playwright/test";
import { square, tap, open } from "./helpers";
test("drag, illegal destination, flip, undo and reset during search", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator("#side").selectOption("b");
  await page.locator("#start").click();
  await expect(page.locator("#engineStatus")).toContainText("Standby");
  await tap(page, "e2");
  await tap(page, "e5");
  await expect(page.locator("#history")).toHaveText("No moves yet");
  const a = await square(page, "e2"),
    b = await square(page, "e4");
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator("#state")).toContainText("thinking");
  await page.locator("#flip").click();
  await expect(page.locator("#board")).toHaveClass(/orientation-white/);
  await page.locator("#undo").click();
  await expect(page.locator("#history")).toHaveText("No moves yet");
  await tap(page, "d2");
  await tap(page, "d4");
  await page.locator("#restart").click();
  await page.locator("#reset").click();
  await page.locator("#reset").click();
  await page.waitForTimeout(5500);
  await expect(page.locator("#state")).toHaveText("Ready to start");
  await expect(page.locator("cg-board piece")).toHaveCount(32);
});
test("multithreaded analysis finds mate, then plays it", async ({ page }) => {
  await page.goto("/isolated/");
  await page.locator("#preset").selectOption("Instant");
  await open(page, "Position analysis");
  await page.locator("#notation").fill("7k/5Q2/6K1/8/8/8/8/8 w - - 0 1");
  await page.locator("#fen").click();
  await page.locator("#multi").check();
  await page.locator("#analyze").click();
  await expect(page.locator("#analysisMessage")).toContainText("Best move");
  await expect(page.locator("#candidates")).toContainText("3.");
  await expect(page.locator("#engineStatus")).toContainText("stockfish-19 ·");
  await page.locator("#resume").click();
  await expect(page.locator("#state")).toContainText("White wins by checkmate");
  await expect(page.locator("#history")).toContainText("#");
});
test("touch interaction, promotion choice and valid/invalid imports", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    }),
    page = await ctx.newPage();
  try {
    await page.goto("http://127.0.0.1:4186/chess/");
    await page.locator("#side").selectOption("b");
    await open(page, "Position analysis");
    await page.locator("#notation").fill("1. e4 e5 2. Nf3");
    await page.locator("#pgn").click();
    await expect(page.locator("#history")).toContainText("Nf3");
    await page.locator("#notation").fill("invalid");
    await page.locator("#fen").click();
    await expect(page.locator("#analysisMessage")).toContainText("Error");
    await expect(page.locator("#history")).toContainText("Nf3");
    await page.locator("#notation").fill("7k/P7/8/8/8/8/8/K7 w - - 0 1");
    await page.locator("#fen").click();
    await page.locator("#resume").click();
    for (const key of ["a7", "a8"]) {
      const { x, y } = await square(page, key);
      await page.touchscreen.tap(x, y);
    }
    await expect(page.locator("#promotion button:not(.cancel)")).toHaveCount(4);
    await page.getByRole("button", { name: "Promote to knight" }).click();
    await expect(page.locator("#state")).toContainText("insufficient material");
    await expect(page.locator("#history")).toContainText("a8=N");
  } finally {
    await ctx.close();
  }
});
