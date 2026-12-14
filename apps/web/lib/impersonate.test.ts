import { describe, expect, it } from "vitest";
import {
  IMPERSONATE_TTL_MS,
  signImpersonationToken,
  verifyImpersonationToken,
} from "./impersonate";

describe("impersonate signed cookie", () => {
  const basePayload = {
    targetClerkId: "user_target_123",
    actorClerkId: "user_admin_456",
    targetEmail: "customer@example.com",
    expiresAt: 1_800_000_000_000 + IMPERSONATE_TTL_MS,
  };

  it("round-trips a valid token before expiry", () => {
    const token = signImpersonationToken(basePayload);
    const verified = verifyImpersonationToken(token, 1_800_000_000_000 + 1000);
    expect(verified).toEqual(basePayload);
  });

  it("rejects an expired token", () => {
    const token = signImpersonationToken(basePayload);
    expect(verifyImpersonationToken(token, basePayload.expiresAt + 1)).toBeNull();
  });

  it("rejects a tampered payload or signature", () => {
    const token = signImpersonationToken(basePayload);
    const [encoded, sig] = token.split(".");
    const tamperedSig = `${sig?.slice(0, -2) ?? ""}00`;
    expect(verifyImpersonationToken(`${encoded}.${tamperedSig}`, 1_800_000_000_000)).toBeNull();
    expect(verifyImpersonationToken(`tampered.${sig}`, 1_800_000_000_000)).toBeNull();
    expect(verifyImpersonationToken("malformed", 1_800_000_000_000)).toBeNull();
  });
});
