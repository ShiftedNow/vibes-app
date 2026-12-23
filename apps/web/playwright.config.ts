import { defineConfig, devices } from "@playwright/test";

// Needs the local Supabase (npm run db:start) and a build (npm run build).
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 2,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-GB", timezoneId: "Europe/London" },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "npm run start", url: "http://localhost:3000/login", reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
