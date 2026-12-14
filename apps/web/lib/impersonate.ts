import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod/v4";

export const IMPERSONATE_COOKIE = "sv_impersonate";
export const IMPERSONATE_TTL_MS = 60 * 60 * 1000; // 60 minutes

const DEV_FALLBACK_SECRET = "servyn-dev-impersonate-secret-do-not-use-in-prod";

const PayloadSchema = z.object({
  targetClerkId: z.string().min(1),
  actorClerkId: z.string().min(1),
  targetEmail: z.string().min(1),
  expiresAt: z.number().finite(),
});

export type ImpersonationPayload = z.infer<typeof PayloadSchema>;

function getSecret(): string | null {
  const secret = process.env["IMPERSONATE_SECRET"]?.trim();
  if (secret) return secret;
  if (process.env["NODE_ENV"] !== "production") return DEV_FALLBACK_SECRET;
  return null;
}

export function signImpersonationToken(payload: ImpersonationPayload): string {
  const secret = getSecret();
  if (!secret) {
    throw new Error("IMPERSONATE_SECRET is required in production");
  }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(encoded).digest("hex");
  return `${encoded}.${sig}`;
}

export function verifyImpersonationToken(
  token: string | undefined,
  nowMs: number = Date.now(),
): ImpersonationPayload | null {
  if (!token) return null;
  const secret = getSecret();
  if (!secret) return null;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = createHmac("sha256", secret).update(encoded).digest("hex");
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const raw = Buffer.from(encoded, "base64url").toString("utf8");
    const parsed = PayloadSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    if (parsed.data.expiresAt <= nowMs) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
