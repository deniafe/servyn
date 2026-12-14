import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// fetchPostHogMetrics is a server-only module that uses process.env
// We test its graceful-degradation path only (env var absent → returns null)

describe("fetchPostHogMetrics graceful degradation", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns null when POSTHOG_PERSONAL_API_KEY is not set", async () => {
    delete process.env["POSTHOG_PERSONAL_API_KEY"];
    delete process.env["POSTHOG_PROJECT_ID"];

    const { fetchPostHogMetrics } = await import("./analytics-posthog");
    const result = await fetchPostHogMetrics("discovery", 30);
    expect(result).toBeNull();
  });

  it("returns null when POSTHOG_PROJECT_ID is not set even with an API key", async () => {
    process.env["POSTHOG_PERSONAL_API_KEY"] = "phx_testkey";
    delete process.env["POSTHOG_PROJECT_ID"];

    const { fetchPostHogMetrics } = await import("./analytics-posthog");
    const result = await fetchPostHogMetrics("discovery", 30);
    expect(result).toBeNull();
  });

  it("returns null for non-discovery tabs (PostHog only tracks discovery events)", async () => {
    process.env["POSTHOG_PERSONAL_API_KEY"] = "phx_testkey";
    process.env["POSTHOG_PROJECT_ID"] = "12345";

    const { fetchPostHogMetrics } = await import("./analytics-posthog");
    const result = await fetchPostHogMetrics("vendor_supply", 30);
    expect(result).toBeNull();
  });

  it("returns null when PostHog API fetch throws", async () => {
    process.env["POSTHOG_PERSONAL_API_KEY"] = "phx_testkey";
    process.env["POSTHOG_PROJECT_ID"] = "12345";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Network error")),
    );

    const { fetchPostHogMetrics } = await import("./analytics-posthog");
    const result = await fetchPostHogMetrics("discovery", 30);
    expect(result).toBeNull();

    vi.unstubAllGlobals();
  });

  it("returns null when PostHog API returns a non-ok response", async () => {
    process.env["POSTHOG_PERSONAL_API_KEY"] = "phx_testkey";
    process.env["POSTHOG_PROJECT_ID"] = "12345";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 401 }),
    );

    const { fetchPostHogMetrics } = await import("./analytics-posthog");
    const result = await fetchPostHogMetrics("discovery", 30);
    expect(result).toBeNull();

    vi.unstubAllGlobals();
  });

  it("parses PostHog EventsQuery 2D array results and computes consent rate", async () => {
    process.env["POSTHOG_PERSONAL_API_KEY"] = "phx_testkey";
    process.env["POSTHOG_PROJECT_ID"] = "12345";

    const counts: Record<string, number> = {
      search_submitted: 120,
      category_page_viewed: 85,
      vendor_profile_viewed: 64,
      ai_match_query_submitted: 20,
      ai_match_consent_granted: 15,
      ai_match_page_viewed: 30,
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((_url: string, init?: { body?: string }) => {
        const parsed = JSON.parse(init?.body ?? "{}") as { query?: { event?: string } };
        const event = parsed.query?.event ?? "";
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ results: [[counts[event] ?? 0]] }),
        });
      }),
    );

    const { fetchPostHogMetrics } = await import("./analytics-posthog");
    const result = await fetchPostHogMetrics("discovery", 30);
    expect(result).toEqual({
      searchEvents: 120,
      categoryPageVisits: 85,
      vendorProfileViews: 64,
      aiMatchSessions: 20,
      aiMatchConsentRate: 50, // 15 / 30 * 100
    });

    vi.unstubAllGlobals();
  });
});
