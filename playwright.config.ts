import { defineConfig, devices } from "@playwright/test";

/**
 * Against a local stack by default. Set PERMIT_BASE_URL to run the same suite
 * against a deployment (no local servers are started then).
 */
const base = process.env.PERMIT_BASE_URL ?? "http://localhost:3000";
const local = !process.env.PERMIT_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  timeout: 150_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "test-results/e2e.json" }]],
  use: {
    baseURL: base,
    extraHTTPHeaders: process.env.PERMIT_OPERATOR_KEY
      ? { "x-permit-operator": process.env.PERMIT_OPERATOR_KEY }
      : local
        ? { "x-permit-operator": "local-operator-key" }
        : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ },
  ],
  webServer: local
    ? [
        { command: "npm run dev:store", url: "http://127.0.0.1:8787", reuseExistingServer: true, timeout: 60_000, ignoreHTTPSErrors: true },
        { command: "npm run dev:local", url: "http://localhost:3000", reuseExistingServer: true, timeout: 120_000 },
        { command: "npm run dev:inngest", url: "http://localhost:8288", reuseExistingServer: true, timeout: 180_000 },
      ]
    : undefined,
});
