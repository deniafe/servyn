import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSiteUrl } from "./metadata";

const ENV_KEYS = [
  "NEXT_PUBLIC_APP_URL",
  "VERCEL",
  "VERCEL_PROJECT_PRODUCTION_URL",
  "VERCEL_URL",
] as const;

describe("resolveSiteUrl", () => {
  beforeEach(() => {
    for (const key of ENV_KEYS) {
      vi.stubEnv(key, "");
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ignores localhost NEXT_PUBLIC_APP_URL on Vercel/production and falls back to requestOrigin", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");

    expect(resolveSiteUrl("https://servyn-drab.vercel.app")).toBe(
      "https://servyn-drab.vercel.app",
    );
  });

  it("falls back to VERCEL_PROJECT_PRODUCTION_URL or VERCEL_URL when requestOrigin is absent", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://127.0.0.1:3000");
    vi.stubEnv("VERCEL_URL", "servyn-drab.vercel.app");

    expect(resolveSiteUrl()).toBe("https://servyn-drab.vercel.app");

    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "servyn.net");
    expect(resolveSiteUrl()).toBe("https://servyn.net");
  });

  it("defaults to https://servyn.net when no non-localhost origin is configured", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");

    expect(resolveSiteUrl("http://localhost:3000")).toBe("https://servyn.net");
  });

  it("allows localhost in local development", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000/");

    expect(resolveSiteUrl()).toBe("http://localhost:3000");
  });
});
