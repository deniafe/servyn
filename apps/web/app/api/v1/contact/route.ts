import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { getClientIp } from "@servyn/observability";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";
import { sendEmail } from "@/lib/email";

const logger = createApiLogger("api.contact");

const ContactBodySchema = z.object({
  firstName: z.string().trim().max(100).optional().default(""),
  lastName: z.string().trim().max(100).optional().default(""),
  email: z.string().trim().email().max(200),
  roleType: z.string().trim().max(100).optional().default("Customer"),
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(10).max(5000),
  turnstileToken: z.string().trim().optional().nullable(),
});

const SiteVerifySchema = z.object({
  success: z.boolean().optional(),
});

async function verifyTurnstileToken(token: string, ip: string): Promise<boolean> {
  const secret = process.env["TURNSTILE_SECRET_KEY"];
  if (!secret) return true;

  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", token);
  if (ip && ip !== "unknown") {
    form.set("remoteip", ip);
  }

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
  });
  if (!res.ok) return false;
  const raw: unknown = await res.json().catch(() => null);
  const parsed = SiteVerifySchema.safeParse(raw);
  return parsed.success && parsed.data.success === true;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip = getClientIp(req);
  const rl = await enforceRateLimit("api", ip);
  if (rl) return rl;

  const body: unknown = await req.json().catch(() => null);
  const parsed = ContactBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please provide a valid email address and a message (at least 10 characters).",
        },
      },
      { status: 400 },
    );
  }

  // Fail closed whenever TURNSTILE_SECRET_KEY is configured
  const secretKey = process.env["TURNSTILE_SECRET_KEY"];
  if (secretKey) {
    const token = parsed.data.turnstileToken;
    if (!token) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Please complete the verification check before sending.",
          },
        },
        { status: 400 },
      );
    }
    const valid = await verifyTurnstileToken(token, ip).catch(() => false);
    if (!valid) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message: "Verification check failed. Please try again.",
          },
        },
        { status: 403 },
      );
    }
  }

  const session = await getCurrentIdentity().catch(() => null);
  if (session?.identity.user.id) {
    try {
      await createAdminRepository(getDb()).insertSupportTicket({
        userId: session.identity.user.id,
        subject: `[Contact · ${parsed.data.roleType}] ${parsed.data.subject}`,
        body: `From: ${parsed.data.firstName} ${parsed.data.lastName} <${parsed.data.email}>\n\n${parsed.data.message}`,
        state: "open",
        queue: "general",
      });
    } catch (ticketErr) {
      logger.warn("contact_ticket_insert_failed", {
        error: ticketErr instanceof Error ? ticketErr.message : String(ticketErr),
      });
    }
  }

  const supportInbox = process.env["SUPPORT_EMAIL"] ?? "hello@servyn.net";
  await sendEmail({
    to: supportInbox,
    subject: `[Servyn Contact · ${parsed.data.roleType}] ${parsed.data.subject}`,
    text: `Name: ${parsed.data.firstName} ${parsed.data.lastName}\nEmail: ${parsed.data.email}\nRole: ${parsed.data.roleType}\n\n${parsed.data.message}`,
  }).catch(() => {});

  logger.info("contact_enquiry_received", {
    roleType: parsed.data.roleType,
    subject: parsed.data.subject,
    messageLength: parsed.data.message.length,
    authenticated: Boolean(session?.identity.user.id),
  });

  return NextResponse.json({ ok: true });
}
