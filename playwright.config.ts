import { defineConfig, devices } from "@playwright/test";
import { REGISTRY_STUB_PORT } from "./src/lib/registry/stub";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const chairman = "e2e/.auth/chairman.json";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // HTML report always (npm run test:e2e:report); CI adds PR annotations,
  // locally the progress is printed as a list
  reporter: [
    process.env.CI ? ["github"] : ["list"],
    ["html", { open: "never" }],
  ],
  // The dev server compiles a page on its first request (slow on a cold
  // start, as in CI): give assertions more time than the default 5 s
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Mobile first: phones are the main target, desktop must still work.
  // All projects use Chromium (only browser installed in the container).
  // Tests run signed in as the seed chairman unless they choose another
  // session (storageStateFor in e2e/helpers/auth.ts) or none.
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], storageState: chairman },
      dependencies: ["setup"],
    },
    {
      name: "iphone",
      use: {
        ...devices["iPhone 15"],
        browserName: "chromium",
        storageState: chairman,
      },
      dependencies: ["setup"],
    },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], storageState: chairman },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    // Reuses an already running `npm run dev`, otherwise starts one
    {
      command: "npm run dev",
      url: `${baseURL}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    // Answers instead of the public registries (building wizard lookup)
    {
      command: "npx tsx e2e/registry-stub.ts",
      url: `http://localhost:${REGISTRY_STUB_PORT}/health`,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
