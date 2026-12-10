import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, asUserId } from "@servyn/core";
import { createDisputesService } from "@servyn/domain-disputes";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const rateLimitRes = await enforceRateLimit("api", session.identity.user.id as string);
    if (rateLimitRes) return rateLimitRes;

    const { id } = await params;
    const db = getDb();
    const svc = createDisputesService(db);

    const dispute = await svc.withdrawDispute({
      disputeId: asDisputeId(id),
      customerId: asUserId(session.identity.user.id as string),
    });

    return NextResponse.json({
      ok: true,
      data: { id: dispute.id as string, state: dispute.state, bookingId: dispute.bookingId as string },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}
