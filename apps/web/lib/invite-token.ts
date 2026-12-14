import "server-only";
import { z } from "zod/v4";

export const InviteTokenPayloadSchema = z.object({
  intent: z.enum(["vendor", "seller"]),
  invitationId: z.string().min(1),
  adminId: z.string().min(1),
  createdAt: z.number(),
  expiresAt: z.number(),
});

export type InviteTokenPayload = z.infer<typeof InviteTokenPayloadSchema>;

/**
 * Generates a base64url-encoded HMAC-SHA256 signed invitation token (AD-48).
 * Token format: {base64url(json_payload)}.{base64url(hmac)}
 */
export async function generateInviteToken(
  payload: InviteTokenPayload,
  secret: string,
): Promise<string> {
  const keyMaterial = new TextEncoder().encode(secret);
  const key = await crypto.subtle.importKey(
    "raw",
    keyMaterial,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
  const payloadB64 = toBase64Url(payloadBytes);

  const signature = await crypto.subtle.sign("HMAC", key, payloadBytes);
  const sigB64 = toBase64Url(new Uint8Array(signature));

  return `${payloadB64}.${sigB64}`;
}

/**
 * Verifies a base64url-encoded HMAC-SHA256 invite token.
 * Checks cryptographic signature, payload schema, and expiry timestamp.
 */
export async function verifyInviteToken(
  token: string,
  secret: string,
): Promise<{ ok: true; payload: InviteTokenPayload } | { ok: false }> {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return { ok: false };
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return { ok: false };

    const keyMaterial = new TextEncoder().encode(secret);
    const key = await crypto.subtle.importKey(
      "raw",
      keyMaterial,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );

    const payloadBytes = base64urlDecode(payloadB64);
    const sigBytes = base64urlDecode(sigB64);

    const valid = await crypto.subtle.verify("HMAC", key, sigBytes, payloadBytes);
    if (!valid) return { ok: false };

    const rawJson: unknown = JSON.parse(new TextDecoder().decode(payloadBytes));
    const parsed = InviteTokenPayloadSchema.safeParse(rawJson);
    if (!parsed.success) return { ok: false };

    if (Date.now() > parsed.data.expiresAt) return { ok: false };

    return { ok: true, payload: parsed.data };
  } catch {
    return { ok: false };
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

function base64urlDecode(input: string): Uint8Array<ArrayBuffer> {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
