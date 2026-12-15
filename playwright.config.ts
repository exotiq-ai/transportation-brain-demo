import { defineConfig } from "@playwright/test";

const PORT = 3210;
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 },
    trace: "off",
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: {
    command: `pnpm build && pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}/gate`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: { DEMO_PASSCODE: "e2e-passcode", ADAPTER: "mock" },
  },
});
