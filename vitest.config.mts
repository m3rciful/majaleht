import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Test projects, chosen by file name:
// - unit: `*.test.ts`  — plain logic, server code (Node environment, fast)
// - ui:   `*.test.tsx` — React components (jsdom + Testing Library)
// A `db` project (real Postgres `ku_test`, migrations, rollback per test)
// is added together with Drizzle in phase 1.
export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    env: {
      // Tests use their own database (created by .devcontainer/db-init)
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ?? "postgres://ku:ku@db:5432/ku_test",
    },
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**"],
      reporter: ["text-summary", "html"],
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "ui",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["src/test/setup-ui.ts"],
        },
      },
    ],
  },
});
