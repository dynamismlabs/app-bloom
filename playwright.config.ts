import { defineConfig } from "@playwright/test";

// Bloom's page in a browser and its view in the kit's strict MCP Apps test host (test/host). One
// worker. The spec starts and stops its own server on a disposable data directory, so it can
// restart it, and removes the directory when it's done.
export default defineConfig({
  testDir: "test",
  testMatch: "**/*.browser.spec.ts",
  workers: 1,
  timeout: 120000,
  expect: { timeout: 20000 },
  use: {
    browserName: "chromium",
    launchOptions: { executablePath: process.env.BROWSER_EXECUTABLE_PATH ?? (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined) },
    viewport: { width: 1280, height: 900 },
    screenshot: "only-on-failure",
  },
});
