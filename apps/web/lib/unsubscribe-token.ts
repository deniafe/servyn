import "server-only";
import { createHmac } from "crypto";
import type { NotificationEventType } from "@servyn/shared";

const EXPIRY_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

function getSecret(): string {
  return process.env["UNSUBSCRIBE_SECRET"] ?? "dev-unsub-secret-change-in-prod";
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("hex");
}

/**
 * Generates a signed HMAC token for one-click email unsubscribe.
 * The token encodes userId, eventType, and an expiry timestamp.
 */
export function generateUnsubscribeToken(
  userId: string,
  eventType: NotificationEventType | "all",
): string {
  const expiresAt = Date.now() + EXPIRY_MS;
  const payload = `${userId}|${eventType}|${expiresAt}`;
  const sig = sign(payload);
  return Buffer.from(`${payload}|${sig}`).toString("base64url");
}

export interface UnsubscribeTokenResult {
  userId: string;
  eventType: NotificationEventType | "all";
}

/**
 * Verifies a signed unsubscribe token.
 * Returns null if the token is invalid, malformed, or expired.
 */
export function verifyUnsubscribeToken(
  token: string,
): UnsubscribeTokenResult | null {
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parts = decoded.split("|");
    if (parts.length !== 4) return null;
    const [userId, eventType, expiresAtStr, sig] = parts as [
      string,
      string,
      string,
      string,
    ];
    const expiresAt = parseInt(expiresAtStr, 10);
    if (isNaN(expiresAt) || Date.now() > expiresAt) return null;
    const payload = `${userId}|${eventType}|${expiresAtStr}`;
    const expected = sign(payload);
    if (expected !== sig) return null;
    return { userId, eventType: eventType as NotificationEventType | "all" };
  } catch {
    return null;
  }
}
