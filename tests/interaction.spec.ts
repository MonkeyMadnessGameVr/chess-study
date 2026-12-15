import { test, expect, type Page } from "@playwright/test";
import { square, tap, open } from "./helpers";

async function drag(page: Page, from: string, to: string) {
  const a = await square(page, from),
    b = await square(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}
async function manualGame(page: Page) {
  await page.goto("./");
  await page.locator("#side").selectOption("b");
  await page.locator("#preset").selectOption("Instant");
  await page.locator("#start").click();
}
async function load(page: Page, fen: string) {
  await open(page, "Position analysis");
  await page.locator("#notation").fill(fen);
  await page.locator("#fen").click();
  await page.locator("#resume").click();
}

test("coordinate toggle works and nothing covers the board", async ({
  page,
}) => {
  await page.goto("./");
  await open(page, "Appearance");
  const box = page.getByRole("checkbox", { name: "Coordinate labels" });
  await expect(box).toBeChecked();
  expect((await box.boundingBox())!.width).toBeLessThan(40);
  await expect(page.locator("#coordLabels span")).toHaveCount(16);
  await box.uncheck();
  await expect(page.locator("#coordLabels span")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("#coordLabels span")).toHaveCount(0);
});

test("pointer stays accurate after scrolling, resizing and flipping", async ({
  page,
}) => {
  await manualGame(page);
  // Leave the board partly scrolled away and drag without scrolling it back.
  await page.locator("#debug summary").click();
  await page.evaluate(() => scrollTo(0, 900));
  await page.evaluate(() => scrollTo(0, 170));
  const board = (await page.locator("cg-board").boundingBox())!;
  expect(board.y).toBeLessThan(0);
  const from = await square(page, "e2", false),
    to = await square(page, "e4", false);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator("#history")).toContainText("e4");
  await expect(page.locator("#state")).toContainText("Your move");
  await page.setViewportSize({ width: 700, height: 900 });
  await page.locator("#flip").click();
  await drag(page, "g1", "f3");
  await expect(page.locator("#history")).toContainText("Nf3");
  await expect(page.locator("#state")).toContainText("Your move");
  await page.setViewportSize({ width: 1920, height: 1080 });
  await tap(page, "d2");
  await expect(page.locator("square.selected")).toHaveCount(1);
  const large = (await page.locator("cg-board").boundingBox())!;
  expect(large.width).toBeGreaterThan(900);
  expect(Math.abs(large.width - large.height)).toBeLessThan(1);
});

test("illegal and off-board drops leave the position alone", async ({
  page,
}) => {
  await manualGame(page);
  await drag(page, "e2", "e5");
  await expect(page.locator("#history")).toHaveText("No moves yet");
  const a = await square(page, "e2");
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(5, 5, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator("#history")).toHaveText("No moves yet");
  await expect(page.locator("cg-board piece:not(.ghost)")).toHaveCount(32);
  expect(await page.evaluate(() => getSelection()!.toString())).toBe("");
});

test("reset and undo keep the loaded engine and its hash table", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Native = window.Worker;
    const seen = { workers: 0, commands: [] as string[] };
    Object.assign(window, { seen });
    window.Worker = class extends Native {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        seen.workers++;
      }
      postMessage(message: unknown) {
        seen.commands.push(String(message));
        super.postMessage(message);
      }
    };
  });
  await manualGame(page);
  await drag(page, "e2", "e4");
  await expect(page.locator("#history tr td").nth(2)).not.toHaveText("—");
  await page.locator("#undo").click();
  await drag(page, "d2", "d4");
  await expect(page.locator("#history tr td").nth(2)).not.toHaveText("—");
  await page.locator("#restart").click();
  await drag(page, "c2", "c4");
  await expect(page.locator("#history tr td").nth(2)).not.toHaveText("—");
  const seen = await page.evaluate(() => (window as any).seen);
  expect(seen.workers).toBe(1);
  const count = (text: string) =>
    seen.commands.filter((c: string) => c.startsWith(text)).length;
  expect(count("setoption name Hash")).toBe(1);
  expect(count("setoption name Skill Level value 20")).toBe(1);
  expect(count("ucinewgame")).toBe(2);
});

test("promotion can be canceled, and a finished game shows its result", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator("#side").selectOption("b");
  await load(page, "7k/P7/8/8/8/8/8/K7 w - - 0 1");
  for (const dismiss of ["escape", "outside", "button"]) {
    await tap(page, "a7");
    await tap(page, "a8");
    await expect(page.locator("#promotion")).toBeVisible();
    if (dismiss === "escape") await page.keyboard.press("Escape");
    else if (dismiss === "outside") await page.mouse.click(5, 5);
    else await page.getByRole("button", { name: "Cancel promotion" }).click();
    await expect(page.locator("#promotion")).toBeHidden();
    await expect(page.locator("#history")).toHaveText("No moves yet");
    await expect(page.locator("#state")).toContainText("Your move");
  }
  await tap(page, "a7");
  await tap(page, "a8");
  await page.getByRole("button", { name: "Promote to bishop" }).click();
  await expect(page.locator("#result")).toContainText("insufficient material");
  await page.locator("#resultClose").click();
  await expect(page.locator("#result")).toBeHidden();
  await expect(page.locator("#history")).toContainText("a8=B");
});

test("check is highlighted and last-move marks clear on reset", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator("#side").selectOption("b");
  await load(page, "4r2k/8/8/8/8/8/8/4K3 w - - 0 1");
  await expect(page.locator("square.check")).toHaveCount(1);
  await tap(page, "e1");
  // The king may not stay on the checking file.
  await expect(page.locator("square.move-dest")).toHaveCount(4);
  await tap(page, "d2");
  await expect(page.locator("square.last-move").first()).toBeAttached();
  await page.locator("#reset").click();
  await expect(
    page.locator("square.last-move:visible, square.check:visible"),
  ).toHaveCount(0);
});

test("touch drag moves a piece without scrolling the page", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Real touch input needs CDP");
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
  });
  try {
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:4186/chess/");
    await page.locator("#side").selectOption("b");
    await page.locator("#preset").selectOption("Instant");
    await page.locator("#start").tap();
    const a = await square(page, "e2"),
      b = await square(page, "e4");
    const before = await page.evaluate(() => scrollY);
    const cdp = await context.newCDPSession(page);
    const touch = (type: string, points: { x: number; y: number }[]) =>
      cdp.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints: points,
      });
    await touch("touchStart", [a]);
    for (let n = 1; n <= 8; n++)
      await touch("touchMove", [{ x: a.x, y: a.y + ((b.y - a.y) * n) / 8 }]);
    await touch("touchEnd", []);
    await expect(page.locator("#history")).toContainText("e4");
    expect(await page.evaluate(() => scrollY)).toBe(before);
  } finally {
    await context.close();
  }
});
