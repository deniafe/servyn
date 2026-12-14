import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  generateR2PresignedUrl,
  getR2Config,
  getR2PublicCdnOrigin,
  getR2PublicConfig,
} from "./r2-presign";

const ENV_KEYS = [
  "CLOUDFLARE_R2_ACCOUNT_ID",
  "CLOUDFLARE_R2_PRIVATE_ACCESS_KEY_ID",
  "CLOUDFLARE_R2_PRIVATE_SECRET_ACCESS_KEY",
  "CLOUDFLARE_R2_PRIVATE_BUCKET",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_PUBLIC_BUCKET",
  "R2_PRIVATE_BUCKET",
  "NEXT_PUBLIC_R2_CDN_URL",
  "AWS_ENDPOINT_URL_S3",
  "AWS_REGION",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "NEON_STORAGE_PRIVATE_BUCKET",
  "NEON_STORAGE_PUBLIC_BUCKET",
] as const;

describe("r2-presign (Cloudflare R2 + Neon Object Storage fallback)", () => {
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  it("returns null when neither R2 nor Neon Object Storage is configured", () => {
    expect(getR2Config()).toBeNull();
    expect(getR2PublicConfig()).toBeNull();
    expect(getR2PublicCdnOrigin()).toBeNull();
  });

  it("prefers CLOUDFLARE_R2_* over AWS_* when both are set", () => {
    process.env.CLOUDFLARE_R2_ACCOUNT_ID = "cf_acct";
    process.env.CLOUDFLARE_R2_PRIVATE_ACCESS_KEY_ID = "cf_key";
    process.env.CLOUDFLARE_R2_PRIVATE_SECRET_ACCESS_KEY = "cf_secret";
    process.env.CLOUDFLARE_R2_PRIVATE_BUCKET = "cf-private";

    process.env.AWS_ENDPOINT_URL_S3 = "https://storage.neon.example";
    process.env.AWS_ACCESS_KEY_ID = "neon_key";
    process.env.AWS_SECRET_ACCESS_KEY = "neon_secret";

    expect(getR2Config()).toEqual({
      accountId: "cf_acct",
      accessKeyId: "cf_key",
      secretAccessKey: "cf_secret",
      bucket: "cf-private",
    });
  });

  it("falls back to Neon Object Storage AWS_* env vars when R2 vars are absent", () => {
    process.env.AWS_ENDPOINT_URL_S3 = "https://storage.neon.example/";
    process.env.AWS_REGION = "eu-central-1";
    process.env.AWS_ACCESS_KEY_ID = "neon_key";
    process.env.AWS_SECRET_ACCESS_KEY = "neon_secret";
    process.env.NEON_STORAGE_PRIVATE_BUCKET = "neon-priv";
    process.env.NEON_STORAGE_PUBLIC_BUCKET = "neon-pub";

    expect(getR2Config()).toEqual({
      endpoint: "https://storage.neon.example/",
      region: "eu-central-1",
      accessKeyId: "neon_key",
      secretAccessKey: "neon_secret",
      bucket: "neon-priv",
    });

    expect(getR2PublicConfig()).toEqual({
      endpoint: "https://storage.neon.example/",
      region: "eu-central-1",
      accessKeyId: "neon_key",
      secretAccessKey: "neon_secret",
      bucket: "neon-pub",
    });

    expect(getR2PublicCdnOrigin()).toBe("https://storage.neon.example/neon-pub");
  });

  it("signs path-style URLs with custom endpoint and region", () => {
    const url = generateR2PresignedUrl(
      {
        endpoint: "https://storage.neon.example/",
        region: "eu-central-1",
        accessKeyId: "AKIA_NEON",
        secretAccessKey: "secret_neon",
        bucket: "servyn-private",
      },
      {
        method: "PUT",
        objectKey: "verifications/vp_1/id.pdf",
        expiresIn: 900,
        contentType: "application/pdf",
      },
    );

    const parsed = new URL(url);
    expect(parsed.origin).toBe("https://storage.neon.example");
    expect(parsed.pathname).toBe("/servyn-private/verifications/vp_1/id.pdf");
    expect(parsed.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
    const amzDate = parsed.searchParams.get("X-Amz-Date");
    expect(amzDate).toMatch(/^\d{8}T\d{6}Z$/);
    expect(parsed.searchParams.get("X-Amz-Credential")).toContain(`AKIA_NEON/${amzDate?.slice(0, 8)}/`);
    expect(parsed.searchParams.get("X-Amz-Credential")).toContain("/eu-central-1/s3/aws4_request");
    expect(parsed.searchParams.get("X-Amz-Signature")).toMatch(/^[a-f0-9]{64}$/);
  });
});
