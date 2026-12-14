import { NextResponse } from "next/server";
import { Webhook } from "svix";
import { asWebhookEventId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createIdentityRepository, ClerkWebhookEventSchema, processClerkWebhookEvent } from "@servyn/domain-identity";
import { inngest } from "@/inngest/client";

export async function POST(request: Request): Promise<NextResponse> {
  const svixId = request.headers.get("svix-id");
  const svixTimestamp = request.headers.get("svix-timestamp");
  const svixSignature = request.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Missing Svix headers" } },
      { status: 400 },
    );
  }

  const signingSecret = process.env["CLERK_WEBHOOK_SECRET"];
  if (!signingSecret) {
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Webhook secret not configured" } },
      { status: 500 },
    );
  }

  const rawBody = await request.text();

  let verifiedPayload: unknown;
  try {
    const wh = new Webhook(signingSecret);
    verifiedPayload = wh.verify(rawBody, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Invalid webhook signature" } },
      { status: 400 },
    );
  }

  const parsed = ClerkWebhookEventSchema.safeParse(verifiedPayload);
  if (!parsed.success) {
    // Acknowledge unsupported Clerk event types cleanly after signature verification
    return NextResponse.json({ ok: true, ignored: true });
  }

  const db = getDb();
  const adminRepo = createAdminRepository(db);
  const identityRepo = createIdentityRepository(db);

  const result = await processClerkWebhookEvent(
    {
      identityRepo,
      upsertWebhookEvent: (input) => adminRepo.upsertWebhookEvent(input),
      updateWebhookEventState: async (id, state, processedAt) => {
        await adminRepo.updateWebhookEventState(asWebhookEventId(id), state, processedAt);
      },
    },
    parsed.data,
    svixId,
  );

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Webhook processing failed" } },
      { status: 500 },
    );
  }

  if (parsed.data.type === "session.created" && !result.deduplicated) {
    try {
      const user = await identityRepo.findUserByClerkId(parsed.data.data.user_id);
      if (user && user.status === "active") {
        await inngest.send({
          name: "notification/send",
          data: {
            userId: user.id as string,
            eventType: "security_alert",
            channels: ["in_app", "email"],
            email: {
              to: user.email,
              subject: "New sign-in to your Servyn account",
              text: "A new sign-in to your Servyn account was detected. If this was not you, please review your security settings at /account immediately.",
            },
            inApp: {
              title: "New sign-in detected",
              body: "You signed in to your Servyn account.",
              url: "/account",
            },
          },
        });
      }
    } catch {
      // Non-fatal: sign-in notification failure must not fail webhook acknowledgement
    }
  }

  return NextResponse.json(result);
}
