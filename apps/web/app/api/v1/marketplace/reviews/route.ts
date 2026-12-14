import { NextResponse } from "next/server";

/**
 * U17: This legacy demo endpoint has been replaced.
 * Use POST /api/v1/bookings/{bookingId}/reviews to submit a review.
 */
export async function POST(): Promise<NextResponse> {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "GONE",
        message: "This endpoint has been removed. Use POST /api/v1/bookings/{bookingId}/reviews",
      },
    },
    { status: 410 },
  );
}

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "GONE",
        message: "This endpoint has been removed. Use GET /api/v1/vendors/{slug}/reviews",
      },
    },
    { status: 410 },
  );
}
