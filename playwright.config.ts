import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const baseURL = "http://localhost:54730";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  timeout: 45_000,
  workers: 1,
  use: { baseURL, trace: "off" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 }, browserName: "chromium" } },
    { name: "mobile", use: { ...devices["iPhone 13"], browserName: "chromium" } },
    ...(process.env.PLAYWRIGHT_FIREFOX === "1"
      ? [{ name: "firefox", grep: /19–20/, use: { ...devices["Desktop Firefox"] } }]
      : []),
  ],
  webServer: {
    command: "node node_modules/next/dist/bin/next start --hostname localhost --port 54730",
    url: baseURL,
    env: { APP_ORIGIN: baseURL },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
