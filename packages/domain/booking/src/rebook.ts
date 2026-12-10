import type { Booking } from "./repository";
import type { EventDetails } from "./schema";

export interface RebookDraft {
  readonly serviceId: string;
  readonly vendorId: string;
  readonly serviceTitle: string;
  readonly servicePriceMinor: number;
  readonly previousAddOns: ReadonlyArray<{ id: string; quantity: number }>;
  readonly eventDetailsTemplate: EventDetails | null;
}

export type RebookResult =
  | { readonly ok: true; readonly draft: RebookDraft }
  | { readonly ok: false; readonly code: "no_longer_available"; readonly message: string };

/**
 * Build a one-action rebook draft from a past booking. The rebook engine
 * (U13): only completed bookings can be rebooked, and the listing must still
 * be active on a non-suspended vendor — otherwise the caller shows a clear
 * "no longer available" state (architecture §10.6).
 */
export function buildRebookDraft(
  pastBooking: Booking,
  activeService: {
    id: string;
    vendorId: string;
    title: string;
    priceMinor: number;
    listingStatus: string;
  } | null,
  vendorSuspended: boolean,
): RebookResult {
  if (pastBooking.status !== "completed") {
    return {
      ok: false,
      code: "no_longer_available",
      message: "Only completed bookings can be rebooked.",
    };
  }
  if (!activeService || activeService.listingStatus !== "active") {
    return {
      ok: false,
      code: "no_longer_available",
      message: "This service is no longer listed.",
    };
  }
  if (vendorSuspended) {
    return {
      ok: false,
      code: "no_longer_available",
      message: "This vendor is not taking bookings right now.",
    };
  }
  return {
    ok: true,
    draft: {
      serviceId: activeService.id,
      vendorId: activeService.vendorId,
      serviceTitle: activeService.title,
      servicePriceMinor: activeService.priceMinor,
      previousAddOns: pastBooking.eventDetails?.selectedAddOns ?? [],
      eventDetailsTemplate: pastBooking.eventDetails
        ? { notes: pastBooking.eventDetails.notes ?? undefined }
        : null,
    },
  };
}

