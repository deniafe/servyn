import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { AppError } from "@servyn/core";
import {
  VENDOR_CHAT_REPLY_JSON_SCHEMA,
  VENDOR_CHAT_REPLY_SYSTEM,
  VendorChatReplySuggestionsSchema,
  getLlmProvider,
  vendorChatReplyPrompt,
} from "@servyn/ai";
import { createLogger } from "@servyn/observability";
import { getCurrentIdentity } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.vendor.ai.chat-replies" });

const RequestBodySchema = z.object({
  kind: z.enum(["booking", "order", "general"]).default("general"),
  recentMessages: z
    .array(
      z.object({
        senderRole: z.enum(["customer", "provider"]),
        body: z.string().min(1).max(1500),
      }),
    )
    .min(1)
    .max(10),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }
  if (session.impersonatedBy) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "IMPERSONATION_FORBIDDEN",
          message: "AI assistants are disabled during impersonation.",
        },
      },
      { status: 403 },
    );
  }

  const vendor = session.identity.vendorProfile;
  if (!vendor) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor or seller profile required." } },
      { status: 403 },
    );
  }

  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  let body: z.infer<typeof RequestBodySchema>;
  try {
    body = RequestBodySchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "VALIDATION_ERROR", message: "At least one recent message is required." },
      },
      { status: 400 },
    );
  }

  try {
    const llm = getLlmProvider();
    const result = await llm.generateObject({
      system: VENDOR_CHAT_REPLY_SYSTEM,
      prompt: vendorChatReplyPrompt(body),
      schema: VendorChatReplySuggestionsSchema,
      jsonSchema: VENDOR_CHAT_REPLY_JSON_SCHEMA,
      maxTokens: 700,
    });

    return NextResponse.json({ ok: true, data: result.object });
  } catch (err) {
    if (err instanceof AppError && err.code === "LLM_UNAVAILABLE") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "LLM_UNAVAILABLE",
            message: "Gemini AI is currently busy or not configured. Please type your reply manually.",
          },
        },
        { status: 503 },
      );
    }

    logger.error("POST /api/v1/vendor/ai/chat-replies failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to suggest replies." } },
      { status: 500 },
    );
  }
}
