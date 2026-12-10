import { describe, it, expect, vi, beforeEach } from "vitest";
import { resolvePostcode } from "./postcodes";

// Mock next/server (not available in test env)
vi.mock("server-only", () => ({}));

// Mock observability logger
vi.mock("@servyn/observability", () => ({
  createLogger: () => ({
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

beforeEach(() => {
  mockFetch.mockReset();
});

describe("resolvePostcode", () => {
  it("returns { lat, lng } for a valid UK postcode", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        status: 200,
        result: { latitude: 53.4414, longitude: -2.2284, postcode: "M14 5FP" },
      }),
    });

    const result = await resolvePostcode("M14 5FP");
    expect(result).toEqual({ lat: 53.4414, lng: -2.2284 });
  });

  it("returns null for an invalid format without making a fetch call", async () => {
    const result = await resolvePostcode("not a postcode");
    expect(result).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns null when postcodes.io returns HTTP 404", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ status: 404, error: "Invalid postcode" }),
    });

    const result = await resolvePostcode("ZZ1 1ZZ");
    expect(result).toBeNull();
  });

  it("returns null when the fetch is aborted (timeout)", async () => {
    mockFetch.mockRejectedValueOnce(
      Object.assign(new Error("The user aborted a request."), { name: "AbortError" }),
    );

    const result = await resolvePostcode("M1 1AE");
    expect(result).toBeNull();
  });

  it("returns null when postcodes.io returns status 200 but result is null", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: 200, result: null }),
    });

    const result = await resolvePostcode("M1 1AE");
    expect(result).toBeNull();
  });
});
