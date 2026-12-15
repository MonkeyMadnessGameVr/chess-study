import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
// E2E_BROWSER=firefox uses Playwright's bundled Firefox instead of Chromium.
const firefox = process.env.E2E_BROWSER === "firefox";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 120000,
  expect: { timeout: 30000 },
  use: {
    baseURL: "http://127.0.0.1:4186/chess/",
    viewport: { width: 1280, height: 800 },
    // Offline tests opt back in; elsewhere the first-visit reload would race.
    serviceWorkers: "block",
    browserName: firefox ? "firefox" : "chromium",
    launchOptions: firefox
      ? {}
      : {
          executablePath:
            process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
            (existsSync(edge) ? edge : undefined),
        },
  },
  webServer: {
    command: "node scripts/test-server.mjs",
    url: "http://127.0.0.1:4186/chess/",
  },
});
