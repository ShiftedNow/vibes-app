import { defineConfig, devices } from "@playwright/test";

// Runs the app's own screens in a phone-sized browser against the local Supabase.
// It checks screens and data. It cannot check maps, push, the photo picker or other parts that need a real phone.
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 2,
  reporter: "list",
  use: { ...devices["Pixel 7"], baseURL: "http://localhost:8081", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-GB", timezoneId: "Europe/London" },
  webServer: { command: "npm run preview", url: "http://localhost:8081", reuseExistingServer: !process.env.CI, timeout: 180_000 },
});
