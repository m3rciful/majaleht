import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Shown on the System page (src/lib/about.ts). The Docker build has no .git:
// it passes the commit as the GIT_COMMIT build argument instead.
function gitCommit(): string {
  if (process.env.GIT_COMMIT) return process.env.GIT_COMMIT.slice(0, 7);
  try {
    return execFileSync("git", ["rev-parse", "--short=7", "HEAD"], {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
  } catch {
    return "";
  }
}
const { version } = JSON.parse(readFileSync("package.json", "utf8")) as {
  version: string;
};

const nextConfig: NextConfig = {
  env: { APP_VERSION: version, APP_COMMIT: gitCommit() },
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  // Dev-only "N" button: top right, away from the bottom tab bar
  devIndicators: { position: "top-right" },
  experimental: {
    // app/global-not-found.tsx: 404 for URLs outside the [locale] root layout
    globalNotFound: true,
    // Document uploads (MAX_DOCUMENT_BYTES = 15 MB in src/lib/documents.ts)
    // plus the form's overhead. Server actions allow 1 MB by default, and
    // the proxy (src/proxy.ts) would cut bodies over 10 MB.
    serverActions: { bodySizeLimit: "16mb" },
    proxyClientMaxBodySize: "16mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Uses src/i18n/request.ts for the locale and messages of each request
const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
