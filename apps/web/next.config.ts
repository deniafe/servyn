import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import createMDX from "@next/mdx";
import * as fs from "node:fs";
import * as path from "node:path";

for (const envFile of [".env", ".env.local"]) {
  const fullPath = path.resolve(process.cwd(), "../..", envFile);
  if (fs.existsSync(fullPath)) {
    process.loadEnvFile(fullPath);
  }
}

const withMDX = createMDX({
  options: {
    remarkPlugins: ["remark-frontmatter", ["remark-mdx-frontmatter", { name: "frontmatter" }]],
  },
});

const nextConfig: NextConfig = {
  pageExtensions: ["ts", "tsx", "mdx"],
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    authInterrupts: true,
  },
  async redirects() {
    return [
      { source: "/account/gdpr", destination: "/account/data-export", permanent: false },
      { source: "/account/data-rights", destination: "/account/data-export", permanent: false },
      { source: "/admin/users/data-rights", destination: "/admin/data-rights", permanent: false },
    ];
  },
  transpilePackages: [
    "@servyn/core",
    "@servyn/db",
    "@servyn/ui",
    "@servyn/shared",
    "@servyn/ai",
    "@servyn/realtime",
    "@servyn/observability",
    "@servyn/domain-identity",
    "@servyn/domain-catalog",
    "@servyn/domain-discovery",
    "@servyn/domain-booking",
    "@servyn/domain-payments",
    "@servyn/domain-disputes",
    "@servyn/domain-messaging",
    "@servyn/domain-reviews",
    "@servyn/domain-commerce",
    "@servyn/domain-notifications",
    "@servyn/domain-admin",
    "@servyn/domain-gdpr",
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withSentryConfig(withMDX(nextConfig), {
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
  },
});
