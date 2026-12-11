import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests for the main flows. They run against a real Clerk development
 * instance and a real Convex deployment, so they need the same env vars as the
 * app plus CLERK_SECRET_KEY (see README, "Browser tests").
 *
 * E2E_BASE_URL points the tests at an already running app (for example the
 * Vercel preview). Without it, Playwright starts `next dev` on port 3000.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // E2E_VIDEO=1 records every test, useful for sharing a walkthrough.
    video: process.env.E2E_VIDEO ? "on" : "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /global\.setup\.ts/ },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run dev:frontend",
        url: baseURL,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
