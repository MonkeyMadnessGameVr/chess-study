import { test, expect } from "@playwright/test";

test("rejects a corrupted bestmove and retries with a fresh real engine", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Native = window.Worker;
    let corrupted = false;
    window.Worker = class extends Native {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.addEventListener("message", (event) => {
          if (!corrupted && String(event.data).startsWith("bestmove ")) {
            corrupted = true;
            event.stopImmediatePropagation();
            this.dispatchEvent(
              new MessageEvent("message", { data: "bestmove e2e8" }),
            );
          }
        });
      }
    };
  });
  await page.goto("./");
  await page.locator("#preset").selectOption("Instant");
  await page.locator("#start").click();
  await expect(page.locator("#state")).toContainText("Your move");
  await expect(page.locator("#history tr")).toHaveCount(1);
  await expect(page.locator("#history td").nth(2)).toHaveText("—");
  await page.getByText("Debugging and logs", { exact: true }).click();
  await page.locator("#level").selectOption("CRITICAL");
  await expect(page.locator("#logview")).toContainText(
    "illegal bestmove: e2e8",
  );
});
test("worker crashes are bounded and manual recovery preserves position", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Native = window.Worker;
    let failures = 2;
    window.Worker = class extends Native {
      postMessage(msg: unknown) {
        if (String(msg).startsWith("go ") && failures-- > 0) {
          queueMicrotask(() =>
            this.dispatchEvent(
              new ErrorEvent("error", { message: "Simulated worker crash" }),
            ),
          );
          return;
        }
        super.postMessage(msg);
      }
    };
  });
  await page.goto("./");
  await page.locator("#preset").selectOption("Instant");
  await page.locator("#start").click();
  await expect(page.locator("#state")).toHaveText("Engine error · white to move");
  await expect(page.locator("#history")).toHaveText("No moves yet");
  await page.locator("#recover").click();
  await expect(page.locator("#state")).toContainText("Your move");
  await expect(page.locator("#history tr")).toHaveCount(1);
});
test("lite fallback loads real WASM and chooses a legal promotion", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Native = window.Worker;
    window.Worker = class extends Native {
      constructor(url: string | URL, options?: WorkerOptions) {
        if (String(url).endsWith("stockfish-19-single.js"))
          throw Error("Full engine unavailable");
        super(url, options);
      }
    };
  });
  await page.goto("./");
  await page.locator("#preset").selectOption("Instant");
  await page.getByText("Position analysis", { exact: true }).click();
  await page.locator("#notation").fill("8/P7/8/8/8/1q6/2k5/K7 w - - 0 1");
  await page.locator("#fen").click();
  await page.locator("#resume").click();
  await expect(page.locator("#history")).toContainText(/a8=[QRNB]/);
  await expect(page.locator("#engineStatus")).toContainText(
    "stockfish-19-lite-single",
  );
});
test("real engine makes the only legal capture and stops at a draw", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator("#preset").selectOption("Instant");
  await page.getByText("Position analysis", { exact: true }).click();
  await page.locator("#notation").fill("8/8/8/8/8/8/r1k5/K7 w - - 0 1");
  await page.locator("#fen").click();
  await page.locator("#resume").click();
  await expect(page.locator("#history")).toContainText("Kxa2");
  await expect(page.locator("#state")).toContainText("insufficient material");
});
