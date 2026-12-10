import "server-only";
import { getDb } from "@servyn/db";
import { asDisputeId, asUserId, asVendorId } from "@servyn/core";
import { createDisputesRepository, type DisputeWithBooking, type Evidence } from "@servyn/domain-disputes";
import { createBookingRepository } from "@servyn/domain-booking";

export interface DisputeDetailView {
  dispute: DisputeWithBooking;
  evidence: Evidence[];
  bookingId: string;
}

export async function loadCustomerDisputeDetail(
  disputeId: string,
  customerId: string,
): Promise<DisputeDetailView | null> {
  const db = getDb();
  const repo = createDisputesRepository(db);
  const dispute = await repo.findDisputeById(asDisputeId(disputeId));
  if (!dispute) return null;

  // Authorization: only the customer who opened the dispute
  if ((dispute.openedBy as string) !== customerId) return null;

  const evidenceList = await repo.findEvidenceByDisputeId(dispute.id);

  // Enrich with booking info
  const rows = await repo.findDisputesByCustomerId(asUserId(customerId));
  const enriched = rows.find((r) => (r.id as string) === disputeId);
  if (!enriched) return null;

  return { dispute: enriched, evidence: evidenceList, bookingId: dispute.bookingId as string };
}

export async function loadVendorDisputeDetail(
  disputeId: string,
  vendorId: string,
): Promise<DisputeDetailView | null> {
  const db = getDb();
  const repo = createDisputesRepository(db);
  const dispute = await repo.findDisputeById(asDisputeId(disputeId));
  if (!dispute) return null;

  // Authorization: vendor must own the booking
  const bookingRepo = createBookingRepository(db);
  const booking = await bookingRepo.findBookingById(dispute.bookingId);
  if (!booking || booking.vendorId !== asVendorId(vendorId)) return null;

  const evidenceList = await repo.findEvidenceByDisputeId(dispute.id);
  const rows = await repo.findDisputesByVendorId(asVendorId(vendorId));
  const enriched = rows.find((r) => (r.id as string) === disputeId);
  if (!enriched) return null;

  return { dispute: enriched, evidence: evidenceList, bookingId: dispute.bookingId as string };
}
