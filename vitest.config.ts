import { defineConfig } from "vitest/config";
import * as path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "server-only": path.resolve(import.meta.dirname, "vitest.setup.ts"),
      // Resolve the Next.js `@/` path alias for apps/web tests.
      "@/": path.resolve(import.meta.dirname, "apps/web/") + "/",
    },
  },
  test: {
    environment: "node",
    include: ["packages/**/*.test.ts", "apps/**/*.test.ts"],
    // Real-Postgres integration tests run separately via `pnpm test:db`
    exclude: ["**/*.db.test.ts", "**/node_modules/**"],
  },
});
