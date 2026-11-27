import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Test projects, chosen by file name:
// - unit: `*.test.ts`    — plain logic, server code (Node environment, fast)
// - ui:   `*.test.tsx`   — React components (jsdom + Testing Library)
// - db:   `*.db.test.ts` — real Postgres `ku_test`: migrated once per run
//   (src/test/db-global-setup.ts), every test in a rolled-back transaction
//   (`dbTest` from src/test/db.ts)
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
          exclude: ["src/**/*.db.test.ts"],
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
      {
        extends: true,
        test: {
          name: "db",
          environment: "node",
          include: ["src/**/*.db.test.ts"],
          globalSetup: ["src/test/db-global-setup.ts"],
        },
      },
    ],
  },
});
