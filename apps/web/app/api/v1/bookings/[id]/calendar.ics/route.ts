import "server-only";
import { getDb } from "@servyn/db";
import { asBookingId, asUserId } from "@servyn/core";
import { createBookingRepository } from "@servyn/domain-booking";
import { createVendorRepository } from "@servyn/domain-catalog";
import { requireAuth } from "@/lib/auth";

function icsEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

function toIcsDate(d: Date): string {
  return `${d.toISOString().replace(/[-:]/g, "").split(".")[0]}Z`;
}

/** ICS calendar download for a booking the requester is a party to. */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<Response> {
  const session = await requireAuth();
  const { id } = await ctx.params;

  const db = getDb();
  const booking = await createBookingRepository(db).findBookingById(asBookingId(id));
  if (!booking) {
    return new Response("Not found", { status: 404 });
  }
  const vendorId = session.identity.vendorProfile?.id;
  const isParty =
    booking.customerId === asUserId(session.identity.user.id as string) ||
    (vendorId !== undefined && booking.vendorId === vendorId);
  if (!isParty) {
    return new Response("Forbidden", { status: 403 });
  }

  const vendor = await createVendorRepository(db).findVendorProfileById(booking.vendorId);
  const end = new Date(booking.scheduledAt.getTime() + booking.durationMinutes * 60_000);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Servyn//Booking//EN",
    "BEGIN:VEVENT",
    `UID:${booking.id}@servyn`,
    `DTSTAMP:${toIcsDate(new Date())}`,
    `DTSTART:${toIcsDate(booking.scheduledAt)}`,
    `DTEND:${toIcsDate(end)}`,
    `SUMMARY:${icsEscape(`${vendor?.businessName ?? "Servyn booking"} — booking`)}`,
    `DESCRIPTION:${icsEscape("Booked on Servyn. Protected payment holds your money until the service is complete.")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return new Response(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="servyn-booking-${booking.id}.ics"`,
    },
  });
}
