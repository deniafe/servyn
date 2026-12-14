import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("fetchSearchConsoleMetrics graceful degradation", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
  });

  it("returns null when GOOGLE_SEARCH_CONSOLE_KEY is not set", async () => {
    delete process.env["GOOGLE_SEARCH_CONSOLE_KEY"];
    delete process.env["GOOGLE_SEARCH_CONSOLE_SITE_URL"];

    const { fetchSearchConsoleMetrics } = await import("./analytics-search-console");
    const result = await fetchSearchConsoleMetrics(30);
    expect(result).toBeNull();
  });

  it("returns null when GOOGLE_SEARCH_CONSOLE_SITE_URL is not set", async () => {
    process.env["GOOGLE_SEARCH_CONSOLE_KEY"] = Buffer.from("{}").toString("base64");
    delete process.env["GOOGLE_SEARCH_CONSOLE_SITE_URL"];

    const { fetchSearchConsoleMetrics } = await import("./analytics-search-console");
    const result = await fetchSearchConsoleMetrics(30);
    expect(result).toBeNull();
  });

  it("returns null when service account JSON is invalid base64", async () => {
    process.env["GOOGLE_SEARCH_CONSOLE_KEY"] = "not_valid_base64!!!";
    process.env["GOOGLE_SEARCH_CONSOLE_SITE_URL"] = "https://servyn.co.uk";

    const { fetchSearchConsoleMetrics } = await import("./analytics-search-console");
    // Buffer.from with invalid base64 doesn't throw, but JSON.parse will throw on the result
    const result = await fetchSearchConsoleMetrics(30);
    expect(result).toBeNull();
  });

  it("returns null when Google token exchange fetch throws", async () => {
    const keyJson = JSON.stringify({
      client_email: "test@test.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\nMIIEvAIBADA...\n-----END PRIVATE KEY-----\n",
    });
    process.env["GOOGLE_SEARCH_CONSOLE_KEY"] = Buffer.from(keyJson).toString("base64");
    process.env["GOOGLE_SEARCH_CONSOLE_SITE_URL"] = "https://servyn.co.uk";

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network error")));

    const { fetchSearchConsoleMetrics } = await import("./analytics-search-console");
    const result = await fetchSearchConsoleMetrics(30);
    expect(result).toBeNull();
  });

  it("returns null when token exchange returns non-ok", async () => {
    const keyJson = JSON.stringify({
      client_email: "test@test.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\nMIIEvAIBADA...\n-----END PRIVATE KEY-----\n",
    });
    process.env["GOOGLE_SEARCH_CONSOLE_KEY"] = Buffer.from(keyJson).toString("base64");
    process.env["GOOGLE_SEARCH_CONSOLE_SITE_URL"] = "https://servyn.co.uk";

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401 }));

    const { fetchSearchConsoleMetrics } = await import("./analytics-search-console");
    const result = await fetchSearchConsoleMetrics(30);
    expect(result).toBeNull();
  });
});
