import { describe, expect, it, vi } from "vitest";
import { isTransientGeminiError, withGeminiRetry } from "./retry";

describe("isTransientGeminiError", () => {
  it("identifies 503 and 429 status errors", () => {
    expect(isTransientGeminiError({ status: 503, message: "Service Unavailable" })).toBe(true);
    expect(isTransientGeminiError({ statusCode: 429, message: "Too Many Requests" })).toBe(true);
    expect(isTransientGeminiError(new Error("RESOURCE_EXHAUSTED"))).toBe(true);
  });

  it("returns false for non-transient 400/401 errors", () => {
    expect(isTransientGeminiError({ status: 400, message: "Invalid argument" })).toBe(false);
    expect(isTransientGeminiError({ status: 401, message: "Unauthorized" })).toBe(false);
  });
});

describe("withGeminiRetry", () => {
  it("retries on 503/429 and resolves once a subsequent attempt succeeds", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    let calls = 0;

    const result = await withGeminiRetry(
      () => {
        calls += 1;
        if (calls === 1) return Promise.reject(Object.assign(new Error("Busy"), { status: 503 }));
        if (calls === 2) return Promise.reject(Object.assign(new Error("Rate limit"), { status: 429 }));
        return Promise.resolve("ok");
      },
      { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 1000, jitterMs: 0, sleep },
    );

    expect(result).toBe("ok");
    expect(calls).toBe(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenNthCalledWith(1, 100);
    expect(sleep).toHaveBeenNthCalledWith(2, 200);
  });

  it("switches useFallbackModel to true after fallbackAfterAttempt", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const seenFallbackFlags: boolean[] = [];

    const result = await withGeminiRetry(
      (_attempt, useFallback) => {
        seenFallbackFlags.push(useFallback);
        if (seenFallbackFlags.length < 5) {
          return Promise.reject(Object.assign(new Error("Overloaded"), { status: 503 }));
        }
        return Promise.resolve("fallback-ok");
      },
      { maxAttempts: 6, fallbackAfterAttempt: 4, baseDelayMs: 50, maxDelayMs: 200, jitterMs: 0, sleep },
    );

    expect(result).toBe("fallback-ok");
    expect(seenFallbackFlags).toEqual([false, false, false, false, true]);
  });

  it("does not retry non-transient 400 errors", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    let calls = 0;

    await expect(
      withGeminiRetry(
        () => {
          calls += 1;
          return Promise.reject(Object.assign(new Error("Bad request"), { status: 400 }));
        },
        { maxAttempts: 6, sleep },
      ),
    ).rejects.toMatchObject({ status: 400 });

    expect(calls).toBe(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("throws after exhausting maxAttempts", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    let calls = 0;

    await expect(
      withGeminiRetry(
        () => {
          calls += 1;
          return Promise.reject(Object.assign(new Error("Still busy"), { status: 503 }));
        },
        { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 50, jitterMs: 0, sleep },
      ),
    ).rejects.toMatchObject({ status: 503 });

    expect(calls).toBe(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("switches to fallback model on attempt 2 with interactive defaults and enforces maxTotalMs", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const seenFallbackFlags: boolean[] = [];

    const result = await withGeminiRetry(
      (_attempt, useFallback) => {
        seenFallbackFlags.push(useFallback);
        if (seenFallbackFlags.length === 1) {
          return Promise.reject(Object.assign(new Error("Busy"), { status: 503 }));
        }
        return Promise.resolve("fallback-ok");
      },
      { sleep },
    );

    expect(result).toBe("fallback-ok");
    expect(seenFallbackFlags).toEqual([false, true]);

    let budgetCalls = 0;
    await expect(
      withGeminiRetry(
        () => {
          budgetCalls += 1;
          return Promise.reject(Object.assign(new Error("Timed out"), { status: 504 }));
        },
        { maxAttempts: 5, baseDelayMs: 50, maxTotalMs: 10, sleep },
      ),
    ).rejects.toMatchObject({ status: 504 });

    expect(budgetCalls).toBe(1);
  });
});
