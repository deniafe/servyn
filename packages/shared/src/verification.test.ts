import { describe, it, expect } from "vitest";
import {
  CreateVerificationSchema,
  UpdateVerificationMetadataSchema,
  VerificationDtoSchema,
} from "./verification";

describe("CreateVerificationSchema", () => {
  it("accepts a valid identity verification with pdf content type", () => {
    const result = CreateVerificationSchema.safeParse({
      kind: "identity",
      contentType: "application/pdf",
    });
    expect(result.success).toBe(true);
  });

  it("accepts jpeg content type", () => {
    const result = CreateVerificationSchema.safeParse({
      kind: "business",
      contentType: "image/jpeg",
    });
    expect(result.success).toBe(true);
  });

  it("rejects unsupported MIME type", () => {
    const result = CreateVerificationSchema.safeParse({
      kind: "identity",
      contentType: "text/plain",
    });
    expect(result.success).toBe(false);
  });

  it("defaults contentType to application/pdf when omitted", () => {
    const result = CreateVerificationSchema.safeParse({ kind: "dbs" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.contentType).toBe("application/pdf");
    }
  });

  it("rejects unknown kind", () => {
    const result = CreateVerificationSchema.safeParse({
      kind: "unknown_kind",
      contentType: "application/pdf",
    });
    expect(result.success).toBe(false);
  });
});

describe("VerificationDtoSchema", () => {
  it("parses a full verification DTO round-trip", () => {
    const input = {
      id: "v01",
      vendorId: "vnd01",
      kind: "identity",
      state: "pending",
      objectKey: "verifications/vnd01/identity-123",
      expiresOn: null,
      metadata: { issuedBy: "DVLA", certificateNumber: "ABC123" },
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    };
    const result = VerificationDtoSchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.kind).toBe("identity");
      expect(result.data.state).toBe("pending");
      expect(result.data.objectKey).toBe("verifications/vnd01/identity-123");
    }
  });

  it("accepts null objectKey and expiresOn", () => {
    const result = VerificationDtoSchema.safeParse({
      id: "v01",
      vendorId: "vnd01",
      kind: "business",
      state: "unverified",
      objectKey: null,
      expiresOn: null,
      metadata: undefined,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });
});

describe("UpdateVerificationMetadataSchema", () => {
  it("accepts partial updates (only expiresOn)", () => {
    const result = UpdateVerificationMetadataSchema.safeParse({
      expiresOn: "2027-01-01",
    });
    expect(result.success).toBe(true);
  });

  it("accepts an empty object (all fields optional)", () => {
    const result = UpdateVerificationMetadataSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("accepts null expiresOn to clear the date", () => {
    const result = UpdateVerificationMetadataSchema.safeParse({ expiresOn: null });
    expect(result.success).toBe(true);
  });
});
