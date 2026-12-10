import "server-only";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { rebookDraft } from "@/lib/booking-service";

async function handleRebook(id: string): Promise<NextResponse> {
  const session = await requireAuth();
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  try {
    const result = await rebookDraft(id, session.identity.user.id as string);
    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    return appErrorResponse(err);
  }
}

/** Rebook eligibility + prefill draft for a past booking (U13 rebook engine, spec §7). */
export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await ctx.params;
  return handleRebook(id);
}

/** Backwards-compatible GET alias for rebook draft lookup. */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await ctx.params;
  return handleRebook(id);
}
