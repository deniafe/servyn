"use server";

import { revalidatePath } from "next/cache";
import { createLogger } from "@servyn/observability";
import {
  BookingActionSchema,
  CreateBookingSchema,
  type BookingActionInput,
  type CreateBookingInput,
} from "@servyn/shared";
import { requireAuth } from "@/lib/auth";
import {
  captureTestPayment,
  createBookingOrchestrated,
  feePreview,
  performBookingAction,
  previewRefund,
  rebookDraft,
  isTestPaymentsEnabled,
} from "@/lib/booking-service";

const logger = createLogger({ service: "web", module: "customer.booking.actions" });

export type BookingActionResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string; readonly details?: Record<string, unknown> } };

function toActionError(err: unknown): {
  code: string;
  message: string;
  details?: Record<string, unknown>;
} {
  if (err instanceof Error && "code" in err && "httpStatus" in err) {
    const appErr = err as unknown as {
      code: string;
      message: string;
      details?: Record<string, unknown>;
    };
    return { code: appErr.code, message: appErr.message, ...(appErr.details ? { details: appErr.details } : {}) };
  }
  return { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." };
}

/** Create a booking (request / instant models) from the wizard. */
export async function createBookingAction(
  input: CreateBookingInput,
  idempotencyKey: string,
): Promise<BookingActionResult<{ bookingId: string; status: string; replayed: boolean }>> {
  const session = await requireAuth();
  const parsed = CreateBookingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid booking data.",
      },
    };
  }
  try {
    const result = await createBookingOrchestrated(
      session.identity.user.id as string,
      parsed.data,
      { idempotencyKey },
    );
    revalidatePath("/bookings");
    return {
      ok: true,
      data: { bookingId: result.bookingId, status: result.status, replayed: result.replayed },
    };
  } catch (err) {
    logger.warn("create booking action failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: toActionError(err) };
  }
}

/** Test-mode pay bridge (spec 13.md Decision 2). */
export async function payBookingAction(
  bookingId: string,
): Promise<BookingActionResult<{ bookingId: string; status: string; testMode: boolean }>> {
  const session = await requireAuth();
  if (!isTestPaymentsEnabled()) {
    return {
      ok: false,
      error: { code: "CONFLICT", message: "Card payments are not enabled yet." },
    };
  }
  try {
    const booking = await captureTestPayment(bookingId, session.identity.user.id as string);
    revalidatePath(`/bookings/${bookingId}`);
    revalidatePath(`/bookings/${bookingId}/completion`);
    revalidatePath("/bookings");
    return {
      ok: true,
      data: { bookingId: booking.id, status: booking.status, testMode: true },
    };
  } catch (err) {
    logger.warn("pay booking action failed", {
      bookingId,
      error: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: toActionError(err) };
  }
}

/** Apply a booking action (cancel / confirm complete / reschedule…). */
export async function bookingAction(
  bookingId: string,
  action: BookingActionInput,
): Promise<BookingActionResult<{ status: string; refundMinor: number }>> {
  const session = await requireAuth();
  const parsed = BookingActionSchema.safeParse(action);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid action.",
      },
    };
  }
  const vendorId = session.identity.vendorProfile?.id as string | undefined;
  const actor =
    vendorId !== undefined
      ? { kind: "vendor" as const, userId: session.identity.user.id as string, vendorId }
      : { kind: "customer" as const, userId: session.identity.user.id as string };
  try {
    const result = await performBookingAction(bookingId, parsed.data, actor);
    revalidatePath(`/bookings/${bookingId}`);
    revalidatePath(`/bookings/${bookingId}/completion`);
    revalidatePath("/bookings");
    return {
      ok: true,
      data: { status: result.booking.status, refundMinor: result.refundMinor },
    };
  } catch (err) {
    logger.warn("booking action failed", {
      bookingId,
      action: parsed.data.action,
      error: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: toActionError(err) };
  }
}

/** Refund preview for the cancel dialog (pinned policy). */
export async function refundPreviewAction(
  bookingId: string,
): Promise<BookingActionResult<{ refundMinor: number; cancelledBy: "customer" | "vendor" }>> {
  const session = await requireAuth();
  const vendorId = session.identity.vendorProfile?.id as string | undefined;
  try {
    const preview = await previewRefund(bookingId, {
      userId: session.identity.user.id as string,
      vendorId,
    });
    return { ok: true, data: preview };
  } catch (err) {
    return { ok: false, error: toActionError(err) };
  }
}

/** Rebook eligibility + prefill draft. */
export async function rebookDraftAction(
  bookingId: string,
): Promise<
  BookingActionResult<{
    ok: boolean;
    draft?: { serviceId: string; serviceTitle: string; previousAddOns: Array<{ id: string; quantity: number }> };
    code?: string;
    message?: string;
  }>
> {
  const session = await requireAuth();
  try {
    const result = await rebookDraft(bookingId, session.identity.user.id as string);
    if (!result.ok) {
      return { ok: true, data: { ok: false, code: result.code, message: result.message } };
    }
    return {
      ok: true,
      data: {
        ok: true,
        draft: {
          serviceId: result.draft.serviceId,
          serviceTitle: result.draft.serviceTitle,
          previousAddOns: [...result.draft.previousAddOns],
        },
      },
    };
  } catch (err) {
    return { ok: false, error: toActionError(err) };
  }
}

/** Fee preview for the wizard review step (computeFee server-side, AD-07). */
export interface FeePreviewDto {
  readonly model: "on_top" | "taken_out";
  readonly servicePriceMinor: number;
  readonly addOnsMinor: number;
  readonly grossMinor: number;
  readonly platformFeeMinor: number;
  readonly customerTotalMinor: number;
  readonly vendorShareMinor: number;
  readonly depositMinor: number | null;
}

export async function feePreviewAction(
  serviceId: string,
  selected: Array<{ id: string; quantity: number }>,
): Promise<BookingActionResult<FeePreviewDto>> {
  try {
    const preview = await feePreview(serviceId, selected);
    return { ok: true, data: preview };
  } catch (err) {
    return { ok: false, error: toActionError(err) };
  }
}

/** Accept a built quote (customer) — creates the awaiting-payment booking. */
export async function acceptQuoteAction(
  quoteId: string,
): Promise<BookingActionResult<{ bookingId: string }>> {
  const session = await requireAuth();
  const { acceptQuoteOrchestrated } = await import("@/lib/booking-service");
  try {
    const result = await acceptQuoteOrchestrated(session.identity.user.id as string, quoteId);
    revalidatePath("/quotes");
    revalidatePath("/bookings");
    return { ok: true, data: result };
  } catch (err) {
    logger.warn("accept quote action failed", {
      quoteId,
      error: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: toActionError(err) };
  }
}

/** Decline a built quote (customer). */
export async function declineQuoteAction(
  quoteId: string,
): Promise<BookingActionResult<void>> {
  const session = await requireAuth();
  const { declineQuoteAsCustomer } = await import("@/lib/booking-service");
  try {
    await declineQuoteAsCustomer(session.identity.user.id as string, quoteId);
    revalidatePath("/quotes");
    revalidatePath(`/quotes/${quoteId}`);
    return { ok: true, data: undefined };
  } catch (err) {
    logger.warn("decline quote action failed", {
      quoteId,
      error: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: toActionError(err) };
  }
}
