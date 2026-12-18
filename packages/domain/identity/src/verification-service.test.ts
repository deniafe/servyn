import { describe, it, expect } from "vitest";
import {
  computeRolledUpStatus,
  getRequiredKinds,
  getMissingKinds,
  canPublishListing,
  canPublishEnhancedListing,
  getExpiringSoon,
} from "./verification-service";
import type { Verification } from "./repository";

function makeVerification(overrides: {
  kind: Verification["kind"];
  state?: Verification["state"];
  objectKey?: string | null;
  expiresOn?: Date | null;
}): Verification {
  return {
    id: "v01" as Verification["id"],
    vendorId: "vnd01" as Verification["vendorId"],
    kind: overrides.kind,
    state: overrides.state ?? "pending",
    objectKey: overrides.objectKey ?? "some/key",
    expiresOn: overrides.expiresOn ?? null,
    metadata: null,
    createdAt: new Date("2025-01-01"),
    updatedAt: new Date("2025-01-01"),
  };
}

describe("getRequiredKinds", () => {
  it("standard tier returns identity + business", () => {
    expect(getRequiredKinds("standard")).toEqual(["identity", "business"]);
  });

  it("enhanced tier includes dbs, qualification, reference", () => {
    const kinds = getRequiredKinds("enhanced");
    expect(kinds).toContain("dbs");
    expect(kinds).toContain("qualification");
    expect(kinds).toContain("reference");
    expect(kinds).toContain("identity");
    expect(kinds).toContain("business");
  });
});

describe("computeRolledUpStatus", () => {
  const required = getRequiredKinds("standard");

  it("returns unverified when no verifications exist", () => {
    expect(computeRolledUpStatus([], required)).toBe("unverified");
  });

  it("returns verified when all required kinds are verified", () => {
    const verifications: Verification[] = [
      makeVerification({ kind: "identity", state: "verified" }),
      makeVerification({ kind: "business", state: "verified" }),
    ];
    expect(computeRolledUpStatus(verifications, required)).toBe("verified");
  });

  it("returns pending when one is pending and none rejected", () => {
    const verifications: Verification[] = [
      makeVerification({ kind: "identity", state: "pending" }),
      makeVerification({ kind: "business", state: "verified" }),
    ];
    expect(computeRolledUpStatus(verifications, required)).toBe("pending");
  });

  it("returns rejected when any required kind is rejected (beats pending)", () => {
    const verifications: Verification[] = [
      makeVerification({ kind: "identity", state: "rejected" }),
      makeVerification({ kind: "business", state: "pending" }),
    ];
    expect(computeRolledUpStatus(verifications, required)).toBe("rejected");
  });

  it("returns unverified when one kind has no row", () => {
    const verifications: Verification[] = [
      makeVerification({ kind: "identity", state: "verified" }),
    ];
    expect(computeRolledUpStatus(verifications, required)).toBe("unverified");
  });
});

describe("getMissingKinds", () => {
  const required = getRequiredKinds("standard");

  it("returns business when identity is verified but business missing", () => {
    const verifications: Verification[] = [
      makeVerification({ kind: "identity", state: "verified" }),
    ];
    expect(getMissingKinds(verifications, required)).toEqual(["business"]);
  });

  it("includes identity when it is expired", () => {
    const verifications: Verification[] = [
      makeVerification({ kind: "identity", state: "expired" }),
      makeVerification({ kind: "business", state: "verified" }),
    ];
    const missing = getMissingKinds(verifications, required);
    expect(missing).toContain("identity");
    expect(missing).not.toContain("business");
  });

  it("includes rejected kinds as missing", () => {
    const verifications: Verification[] = [
      makeVerification({ kind: "identity", state: "rejected" }),
      makeVerification({ kind: "business", state: "verified" }),
    ];
    expect(getMissingKinds(verifications, required)).toContain("identity");
  });

  it("returns empty when all required are verified", () => {
    const verifications: Verification[] = [
      makeVerification({ kind: "identity", state: "verified" }),
      makeVerification({ kind: "business", state: "verified" }),
    ];
    expect(getMissingKinds(verifications, required)).toEqual([]);
  });
});

describe("canPublishListing", () => {
  it("returns true when verificationStatus is verified", () => {
    expect(canPublishListing({ verificationStatus: "verified" })).toBe(true);
  });

  it("returns false when verificationStatus is pending", () => {
    expect(canPublishListing({ verificationStatus: "pending" })).toBe(false);
  });

  it("returns false when verificationStatus is unverified", () => {
    expect(canPublishListing({ verificationStatus: "unverified" })).toBe(false);
  });

  it("returns false when verificationStatus is rejected", () => {
    expect(canPublishListing({ verificationStatus: "rejected" })).toBe(false);
  });
});

describe("getExpiringSoon", () => {
  const now = new Date("2025-06-01T00:00:00Z");

  it("returns verified verifications expiring within 30 days", () => {
    const verifications: Verification[] = [
      makeVerification({
        kind: "dbs",
        state: "verified",
        expiresOn: new Date("2025-06-20T00:00:00Z"), // 19 days from now
      }),
      makeVerification({
        kind: "qualification",
        state: "verified",
        expiresOn: new Date("2025-09-01T00:00:00Z"), // 92 days from now
      }),
    ];
    const result = getExpiringSoon(verifications, 30, now);
    expect(result).toHaveLength(1);
    expect(result[0]?.kind).toBe("dbs");
  });

  it("excludes already-expired documents (expiresOn <= now)", () => {
    const verifications: Verification[] = [
      makeVerification({
        kind: "dbs",
        state: "verified",
        expiresOn: new Date("2025-05-01T00:00:00Z"), // before now
      }),
    ];
    const result = getExpiringSoon(verifications, 30, now);
    expect(result).toHaveLength(0);
  });

  it("excludes non-verified documents", () => {
    const verifications: Verification[] = [
      makeVerification({
        kind: "dbs",
        state: "pending",
        expiresOn: new Date("2025-06-15T00:00:00Z"),
      }),
    ];
    const result = getExpiringSoon(verifications, 30, now);
    expect(result).toHaveLength(0);
  });

  it("returns empty when no documents have expiry dates", () => {
    const verifications: Verification[] = [
      makeVerification({ kind: "identity", state: "verified", expiresOn: null }),
    ];
    const result = getExpiringSoon(verifications, 30, now);
    expect(result).toHaveLength(0);
  });
});

describe("canPublishEnhancedListing", () => {
  const allEnhancedVerified: Verification[] = [
    makeVerification({ kind: "identity", state: "verified" }),
    makeVerification({ kind: "business", state: "verified" }),
    makeVerification({ kind: "dbs", state: "verified" }),
    makeVerification({ kind: "qualification", state: "verified" }),
    makeVerification({ kind: "reference", state: "verified" }),
    makeVerification({ kind: "insurance", state: "verified" }),
  ];

  it("returns true when all six kinds verified, verificationStatus verified, and policy accepted", () => {
    expect(
      canPublishEnhancedListing(
        { verificationStatus: "verified", safeguardingPolicyAcceptedAt: new Date() },
        allEnhancedVerified,
      ),
    ).toBe(true);
  });

  it("returns false when safeguardingPolicyAcceptedAt is null", () => {
    expect(
      canPublishEnhancedListing(
        { verificationStatus: "verified", safeguardingPolicyAcceptedAt: null },
        allEnhancedVerified,
      ),
    ).toBe(false);
  });

  it("returns false when dbs verification is missing", () => {
    const missingDbs = allEnhancedVerified.filter((v) => v.kind !== "dbs");
    expect(
      canPublishEnhancedListing(
        { verificationStatus: "verified", safeguardingPolicyAcceptedAt: new Date() },
        missingDbs,
      ),
    ).toBe(false);
  });

  it("returns false when qualification is rejected", () => {
    const withRejectedQual = allEnhancedVerified.map((v) =>
      v.kind === "qualification" ? { ...v, state: "rejected" as const } : v,
    );
    expect(
      canPublishEnhancedListing(
        { verificationStatus: "verified", safeguardingPolicyAcceptedAt: new Date() },
        withRejectedQual,
      ),
    ).toBe(false);
  });

  it("returns false when verificationStatus is pending even if all docs verified", () => {
    expect(
      canPublishEnhancedListing(
        { verificationStatus: "pending", safeguardingPolicyAcceptedAt: new Date() },
        allEnhancedVerified,
      ),
    ).toBe(false);
  });

  it("returns false when reference is expired", () => {
    const withExpiredRef = allEnhancedVerified.map((v) =>
      v.kind === "reference" ? { ...v, state: "expired" as const } : v,
    );
    expect(
      canPublishEnhancedListing(
        { verificationStatus: "verified", safeguardingPolicyAcceptedAt: new Date() },
        withExpiredRef,
      ),
    ).toBe(false);
  });

  it("returns false when dbs is pending while vendor verificationStatus is verified", () => {
    const withPendingDbs = allEnhancedVerified.map((v) =>
      v.kind === "dbs" ? { ...v, state: "pending" as const } : v,
    );
    expect(
      canPublishEnhancedListing(
        { verificationStatus: "verified", safeguardingPolicyAcceptedAt: new Date() },
        withPendingDbs,
      ),
    ).toBe(false);
  });

  it("returns false when verified dbs has expiresOn <= now", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    const withWallClockExpiredDbs = allEnhancedVerified.map((v) =>
      v.kind === "dbs"
        ? { ...v, state: "verified" as const, expiresOn: new Date("2026-05-01T00:00:00Z") }
        : v,
    );
    expect(
      canPublishEnhancedListing(
        { verificationStatus: "verified", safeguardingPolicyAcceptedAt: new Date() },
        withWallClockExpiredDbs,
        now,
      ),
    ).toBe(false);
  });

  it("returns true when all five are verified with expiresOn > now", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    const withValidExpiry = allEnhancedVerified.map((v) =>
      v.kind === "dbs"
        ? { ...v, state: "verified" as const, expiresOn: new Date("2027-06-01T00:00:00Z") }
        : v,
    );
    expect(
      canPublishEnhancedListing(
        { verificationStatus: "verified", safeguardingPolicyAcceptedAt: new Date() },
        withValidExpiry,
        now,
      ),
    ).toBe(true);
  });
});
