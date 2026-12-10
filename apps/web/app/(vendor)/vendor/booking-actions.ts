"use server";

import { revalidatePath } from "next/cache";
import { createLogger } from "@servyn/observability";
import { requireRole } from "@/lib/auth";
import { buildOrDeclineQuote, performBookingAction } from "@/lib/booking-service";
import {
  BookingActionSchema,
  QuoteBuildSchema,
  type BookingActionInput,
  type QuoteBuildInput,
} from "@servyn/shared";

const logger = createLogger({ service: "web", module: "vendor.booking.actions" });

export type VendorBookingActionResult =
  | { readonly ok: true; readonly data: { status: string } }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } };

/** Vendor booking action (accept / decline / start / complete / cancel / reschedule_confirm…). */
export async function vendorBookingAction(
  bookingId: string,
  action: BookingActionInput,
): Promise<VendorBookingActionResult> {
  const gate = await requireRole("vendor", { requireMfa: false });
  if (!gate.allowed || !gate.session.identity.vendorProfile) {
    return { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } };
  }
  const parsed = BookingActionSchema.safeParse(action);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid booking action.",
      },
    };
  }
  const vendor = gate.session.identity.vendorProfile;
  try {
    const result = await performBookingAction(
      bookingId,
      parsed.data,
      {
        kind: "vendor",
        userId: gate.session.identity.user.id as string,
        vendorId: vendor.id as string,
      },
    );
    revalidatePath("/vendor/requests");
    revalidatePath("/bookings");
    revalidatePath(`/bookings/${bookingId}`);
    return { ok: true, data: { status: result.booking.status } };
  } catch (err) {
    logger.warn("vendor booking action failed", {
      bookingId,
      action: parsed.data.action,
      error: err instanceof Error ? err.message : String(err),
    });
    return {
      ok: false,
      error: {
        code: err instanceof Error && "code" in err ? String((err as { code: unknown }).code) : "INTERNAL_ERROR",
        message: err instanceof Error ? err.message : "Action failed.",
      },
    };
  }
}

/** Vendor builds or declines a quote. */
export async function vendorQuoteAction(
  quoteId: string,
  input: QuoteBuildInput,
): Promise<{ readonly ok: boolean; readonly error?: { readonly code: string; readonly message: string } }> {
  const gate = await requireRole("vendor", { requireMfa: false });
  if (!gate.allowed || !gate.session.identity.vendorProfile) {
    return { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } };
  }
  const parsed = QuoteBuildSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid quote data.",
      },
    };
  }
  const vendor = gate.session.identity.vendorProfile;
  try {
    await buildOrDeclineQuote(vendor.id as string, quoteId, parsed.data);
    revalidatePath("/vendor/quotes");
    revalidatePath("/quotes");
    revalidatePath(`/quotes/${quoteId}`);
    return { ok: true };
  } catch (err) {
    logger.warn("vendor quote action failed", {
      quoteId,
      error: err instanceof Error ? err.message : String(err),
    });
    return {
      ok: false,
      error: {
        code: err instanceof Error && "code" in err ? String((err as { code: unknown }).code) : "INTERNAL_ERROR",
        message: err instanceof Error ? err.message : "Could not save the quote.",
      },
    };
  }
}
