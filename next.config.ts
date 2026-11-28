import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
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
