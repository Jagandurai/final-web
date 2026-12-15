import { defineConfig, devices } from "@playwright/test";

// Requires `npm run build` first. Uses the installed Edge; override with E2E_CHANNEL=chrome.
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "*.spec.mjs",
  workers: 1,
  timeout: 60_000,
  use: { baseURL: "http://localhost:3200", channel: process.env.E2E_CHANNEL ?? "msedge" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: process.env.E2E_CHANNEL ?? "msedge" } },
  ],
  webServer: {
    command: "node tests/e2e/server.mjs",
    url: "http://localhost:3200/healthz",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
