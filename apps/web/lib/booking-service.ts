import "server-only";
import { getDb, withTransaction, type DbExecutor } from "@servyn/db";
import {
  AppError,
  asBookingId,
  asQuoteId,
  asUserId,
  asVendorId,
  money,
  newUlid,
  type UserId,
  type VendorId,
} from "@servyn/core";
import {
  buildRebookDraft,
  computeRefund,
  createBookingRepository,
  createBookingWithEvent,
  customerDeclineQuote,
  declineQuote,
  acceptQuote as acceptQuoteDomain,
  buildQuote,
  createQuoteRequest,
  isSlotAvailable,
  EventDetailsSchema,
  QuoteLinesSchema,
  type Booking,
  type BookingEventMetadata,
  type BookingFsmEvent,
  type BookingRepository,
  type QuoteLines,
  type RebookResult,
} from "@servyn/domain-booking";
import { createVendorRepository, createCatalogRepository, type VendorService } from "@servyn/domain-catalog";
import {
  createIdentityRepository,
  canPublishEnhancedListing,
} from "@servyn/domain-identity";
import { createNotificationsRepository } from "@servyn/domain-notifications";
import {
  computeFee,
  createPaymentsRepository,
  transitionPayment,
  type PaymentState,
} from "@servyn/domain-payments";
import { createLogger, getFeatureFlag, isKillSwitchOpen } from "@servyn/observability";
import {
  ChildcareDetailsSchema,
  type CreateBookingInput,
  type QuoteBuildInput,
  type QuoteCreateInput,
  type BookingActionInput,
} from "@servyn/shared";
import { createAdminRepository } from "@servyn/domain-admin";
import { getFeeConfigFromDb } from "@/lib/fee-config";
import { emitBookingEvent } from "@/lib/booking-events";
import { autoReleaseWindowMs } from "@/lib/release-rules";
import { releaseHeldPayment } from "@/lib/release-service";
import {
  buildPayoutPausedEmail,
  buildPayoutReleasedEmail,
  sendPayoutNotificationEmail,
} from "@/lib/payout-emails";
import { createDisputesRepository } from "@servyn/domain-disputes";
import {
  claimIdempotencyKey,
  releaseIdempotencyKey,
  storeIdempotencyResult,
} from "@/lib/idempotency";

// ── Service resolution ───────────────────────────────────────────────────────

const logger = createLogger({ service: "web", module: "booking-service" });

/** Map a catalog VendorService to the booking-domain's structural input. */
function toBookableService(svc: VendorService) {
  return {
    id: svc.id,
    vendorId: svc.vendorId,
    title: svc.title,
    durationMinutes: svc.durationMinutes,
    priceMinor: svc.price.amountMinor,
    addOns: (svc.addOns ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      priceMinor: a.priceMinor,
    })),
    bookingModel: svc.bookingModel,
    leadTimeMinutes: Math.max(svc.leadTimeMinutes, 24 * 60),
    bufferMinutes: svc.bufferMinutes,
  };
}

async function loadActiveService(serviceId: string): Promise<VendorService> {
  const svc = await createVendorRepository(getDb()).findServiceById(serviceId);
  if (!svc) throw new AppError("NOT_FOUND", "Service not found.", 404);
  if (svc.listingStatus !== "active") {
    throw new AppError("CONFLICT", "This service is no longer bookable.", 409);
  }
  return svc;
}

// ── Booking creation ─────────────────────────────────────────────────────────

export interface CreatedBookingResult {
  readonly bookingId: string;
  readonly status: Booking["status"];
}

/**
 * Orchestrated booking creation: load service → resolve add-ons → fee via
 * computeFee → pin policy → validate slot server-side → insert + initial
 * event in one transaction → emit booking/created.
 */
export async function createBookingOrchestrated(
  customerId: string,
  input: CreateBookingInput,
  options: { idempotencyKey: string },
): Promise<CreatedBookingResult & { replayed: boolean }> {
  const claim = await claimIdempotencyKey("bookings.create", options.idempotencyKey);
  if (!claim.claimed) {
    if (claim.existing === "pending") {
      throw new AppError("CONFLICT", "Booking request is already in progress.", 409);
    }
    if (claim.existing) {
      const existing = await createBookingRepository(getDb()).findBookingById(
        asBookingId(claim.existing),
      );
      if (existing) {
        return { bookingId: existing.id, status: existing.status, replayed: true };
      }
    }
  }

  try {
    const svc = await loadActiveService(input.serviceId);
    const vendorRepo = createVendorRepository(getDb());
    const vendor = await vendorRepo.findVendorProfileById(svc.vendorId as string);
    const vendorUser = vendor
      ? await createIdentityRepository(getDb()).findUserById(vendor.userId)
      : null;
    if (!vendor || vendorUser?.status === "suspended") {
      throw new AppError("CONFLICT", "This vendor is not taking bookings right now.", 409);
    }

    // U32: Block enforcement — prevent booking if either party has blocked the other
    if (vendor.userId) {
      const { createMessagingRepository: createMsgRepo } = await import("@servyn/domain-messaging");
      const isBlocked = await createMsgRepo(getDb()).isBlockedBetween(
        customerId,
        vendor.userId,
      );
      if (isBlocked) {
        throw new AppError("USER_BLOCKED", "You cannot book this vendor.", 403);
      }
    }

    const bookable = toBookableService(svc);

    // ── U21: Enhanced-tier (childcare) guard ─────────────────────────────────
    const catalogRepo = createCatalogRepository(getDb());
    const category = svc.categoryId
      ? await catalogRepo.findCategoryById(svc.categoryId as string)
      : null;
    const isEnhancedCategory = category?.trustTier === "enhanced";

    if (isEnhancedCategory) {
      if (!isKillSwitchOpen("childcare.enhanced")) {
        throw new AppError(
          "FORBIDDEN",
          "Childcare enhanced booking is not yet active on this platform.",
          403,
        );
      }
      // Validate childcareDetails presence and shape
      const cdParsed = ChildcareDetailsSchema.safeParse(input.childcareDetails);
      if (!cdParsed.success) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Childcare details (guardian name, children, emergency contact, and parental consent) are required for this service.",
          422,
        );
      }
      // Verify vendor has all five enhanced verifications
      const identityRepo = createIdentityRepository(getDb());
      const verificationList = await identityRepo.findVerificationsByVendorId(vendor.id);
      const vendorFull = await identityRepo.findVendorProfileByUserId(vendor.userId);
      if (!vendorFull || !canPublishEnhancedListing(vendorFull, verificationList)) {
        throw new AppError(
          "FORBIDDEN",
          "This vendor's enhanced verification is not complete. Childcare bookings cannot be accepted.",
          403,
        );
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    const selected: Array<{ id: string; name: string; priceMinor: number; quantity: number }> = [];
    for (const sel of input.selectedAddOns) {
      const match = bookable.addOns.find((a) => a.id === sel.id);
      if (!match) {
        throw new AppError("VALIDATION_ERROR", `Unknown add-on: ${sel.id}`, 422);
      }
      selected.push({
        id: match.id,
        name: match.name,
        priceMinor: match.priceMinor,
        quantity: sel.quantity,
      });
    }

    const gross = money(
      bookable.priceMinor + selected.reduce((sum, l) => sum + l.priceMinor * l.quantity, 0),
    );
    const feeConfig = await getFeeConfigFromDb(createAdminRepository(getDb()));
    const waiver = await createPaymentsRepository(getDb()).findActiveFeeWaiverForVendor(
      asVendorId(svc.vendorId as string),
      new Date(),
    );
    const fee = computeFee(gross, feeConfig, waiver);

    const bookingRepo = createBookingRepository(getDb());
    const policy = await bookingRepo.findLatestPolicyVersion();
    if (!policy) {
      throw new AppError("INTERNAL_ERROR", "No policy version is configured.", 500);
    }

    const eventDetails = input.eventDetails ? EventDetailsSchema.parse(input.eventDetails) : null;

    const booking = await withTransaction(async (tx) =>
      createBookingWithEvent(tx, {
        customerId: asUserId(customerId),
        service: bookable,
        scheduledAt: new Date(input.scheduledAt),
        selectedAddOns: selected,
        eventDetails,
        fee: { gross, platformFee: fee.platformFee, vendorShare: fee.vendorShare },
        policyVersionId: policy.id,
        nowUtc: new Date(),
        ...(isEnhancedCategory && input.childcareDetails
          ? { childcareDetails: input.childcareDetails }
          : {}),
      }),
    );

    await emitBookingEvent("booking/created", {
      vendorId: svc.vendorId as string,
      dates: [booking.scheduledAt.toISOString().slice(0, 10)],
    });

    try {
      const vendorProfile = await createVendorRepository(getDb()).findVendorProfileById(
        svc.vendorId as string,
      );
      if (vendorProfile?.userId) {
        await createNotificationsRepository(getDb()).insertNotification({
          userId: vendorProfile.userId,
          channel: "in_app",
          type: "booking_requested",
          payload: {
            title: "New booking request",
            body: `You have a new booking request for ${svc.title}.`,
            url: `/vendor/bookings/${booking.id as string}`,
          },
          readAt: null,
        });
      }
    } catch (notifErr) {
      logger.warn("booking created in-app notification failed", {
        bookingId: booking.id,
        error: notifErr instanceof Error ? notifErr.message : String(notifErr),
      });
    }

    await storeIdempotencyResult("bookings.create", options.idempotencyKey, booking.id);

    return { bookingId: booking.id, status: booking.status, replayed: false };
  } catch (err) {
    if (claim.claimed) {
      await releaseIdempotencyKey("bookings.create", options.idempotencyKey);
    }
    throw err;
  }
}

// ── Booking actions (FSM) ────────────────────────────────────────────────────

export type ActionActor =
  | { readonly kind: "customer"; readonly userId: string }
  | { readonly kind: "vendor"; readonly userId: string; readonly vendorId: string };

const CUSTOMER_ACTIONS: ReadonlySet<string> = new Set([
  "customer_cancel",
  "customer_confirm_complete",
  "open_dispute",
]);
const VENDOR_ACTIONS: ReadonlySet<string> = new Set([
  "vendor_accept",
  "vendor_decline",
  "vendor_cancel",
  "start_service",
  "mark_complete",
  "no_show",
]);

export interface ActionResultInfo {
  readonly booking: Booking;
  /** Refund owed (pence) when the action was a paid cancellation. */
  readonly refundMinor: number;
}

/**
 * Apply a booking action through booking-fsm.applyTransition inside one
 * transaction. Paid cancellations also write the Refund row (payments repo
 * on the same transaction) and settle cancelled → refunded.
 */
export async function performBookingAction(
  bookingId: string,
  action: BookingActionInput,
  actor: ActionActor,
): Promise<ActionResultInfo> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const booking = await bookingRepo.findBookingById(asBookingId(bookingId));
  if (!booking) throw new AppError("NOT_FOUND", "Booking not found.", 404);

  const isCustomer = booking.customerId === (actor.userId as UserId);
  const isVendor =
    actor.kind === "vendor" && booking.vendorId === (actor.vendorId as VendorId);

  if (CUSTOMER_ACTIONS.has(action.action) && !isCustomer) {
    throw new AppError("FORBIDDEN", "This is not your booking.", 403);
  }
  if (VENDOR_ACTIONS.has(action.action) && !isVendor) {
    throw new AppError("FORBIDDEN", "This booking belongs to another vendor.", 403);
  }
  if (
    (action.action === "reschedule_propose" || action.action === "reschedule_confirm") &&
    !isCustomer &&
    !isVendor
  ) {
    throw new AppError("FORBIDDEN", "Not a party to this booking.", 403);
  }

  // U15: the dispute gate only covers bookings awaiting completion
  // confirmation (payment still held). Post-release disputes are a
  // chargeback/U16 matter, not this path.
  if (action.action === "open_dispute" && booking.status !== "vendor_complete") {
    throw new AppError(
      "INVALID_STATE_TRANSITION",
      "A problem can only be reported on a booking awaiting completion confirmation.",
      409,
      { code: "dispute_window_closed" },
    );
  }

  type DisputeReason =
    | "service_not_delivered"
    | "quality_issue"
    | "no_show"
    | "unauthorised_charge"
    | "other";

  let event: BookingFsmEvent;
  let dispute: { reason: DisputeReason; description: string } | null = null;
  switch (action.action) {
    case "vendor_accept":
      event = { type: "vendor_accept" };
      break;
    case "vendor_decline":
      event = { type: "vendor_decline", reason: action.reason };
      break;
    case "customer_cancel":
      event = { type: "customer_cancel", cancelledAt: new Date() };
      break;
    case "vendor_cancel":
      event = { type: "vendor_cancel", cancelledAt: new Date() };
      break;
    case "start_service":
      event = { type: "start_service" };
      break;
    case "mark_complete":
      event = { type: "mark_complete" };
      break;
    case "customer_confirm_complete":
      event = { type: "customer_confirm_complete" };
      break;
    case "open_dispute":
      event = { type: "open_dispute" };
      dispute = { reason: action.reason, description: action.description };
      break;
    case "no_show":
      event = { type: "no_show", at: new Date() };
      break;
    case "reschedule_propose":
      event = { type: "reschedule_proposed", proposedAt: new Date(action.proposedAt) };
      break;
    case "reschedule_confirm": {
      // The confirmed time must match the latest outstanding proposal, and
      // the new slot must still be free (server-side re-validation).
      const svc = await loadActiveService(booking.serviceId as string);
      const free = await isSlotAvailable(
        db,
        toBookableService(svc),
        new Date(action.newScheduledAt),
        new Date(),
        booking.id,
      );
      if (!free) {
        throw new AppError("CONFLICT", "That slot has just been taken.", 409, {
          code: "slot_taken",
        });
      }
      const events = await bookingRepo.findBookingEventsByBookingId(booking.id);
      const lastProposal = [...events]
        .reverse()
        .find((e) => e.status === booking.status && e.metadata?.proposedAt);
      if (!lastProposal?.metadata?.proposedAt) {
        throw new AppError("CONFLICT", "No reschedule proposal to confirm.", 409);
      }
      if (lastProposal.metadata.proposedAt !== action.newScheduledAt) {
        throw new AppError("CONFLICT", "Confirm the proposed time, not a new one.", 409);
      }
      if (lastProposal.actorId === (actor.userId as UserId)) {
        throw new AppError(
          "FORBIDDEN",
          "The counterparty must confirm this reschedule proposal.",
          403,
        );
      }
      event = { type: "reschedule_confirmed", newScheduledAt: new Date(action.newScheduledAt) };
      break;
    }
  }

  const isCancelEvent =
    event.type === "customer_cancel" || event.type === "vendor_cancel" || event.type === "no_show";

  const { booking: updated, refund, autoReleaseAt } = await withTransaction(async (tx) => {
    const txRepo = createBookingRepository(tx);
    const txPayments = createPaymentsRepository(tx);

    const next = await txRepo.applyTransition({
      bookingId: booking.id,
      event,
      actorId: asUserId(actor.userId),
      metadata: buildEventMetadata(action),
      onRefund: async (refundInfo) => {
        const payment = await txPayments.findPaymentByBookingId(booking.id);
        if (!payment) return; // pre-payment cancel — nothing charged
        const shareReturned = Math.floor(
          (booking.vendorShare.amountMinor * refundInfo.amount.amountMinor) /
            Math.max(booking.grossPrice.amountMinor, 1),
        );
        await txPayments.insertRefund({
          paymentId: payment.id,
          stripeRefundId: `test_${newUlid()}`,
          amount: refundInfo.amount,
          vendorShareReturned: money(shareReturned),
          reason: refundInfo.reason,
        });
      },
    });

    // Settle cancelled → refunded when a refund was recorded, preserving the refund amount.
    if (isCancelEvent && next.booking.status === "cancelled" && next.refund !== null) {
      const settled = await txRepo.applyTransition({
        bookingId: booking.id,
        event: { type: "refund_settled" },
        actorId: asUserId(actor.userId),
      });
      return { booking: settled.booking, refund: next.refund, autoReleaseAt: null as Date | null };
    }

    // U15: persist the 48h auto-release deadline atomically with mark_complete.
    let scheduledAutoReleaseAt: Date | null = null;
    if (event.type === "mark_complete" && next.booking.status === "vendor_complete") {
      scheduledAutoReleaseAt = new Date(Date.now() + autoReleaseWindowMs());
      const payment = await txPayments.findPaymentByBookingId(booking.id);
      if (payment && payment.state === "held") {
        await txPayments.updatePaymentState(payment.id, payment.state, {
          autoReleaseAt: scheduledAutoReleaseAt,
        });
      }
    }

    // U15: dispute gate — booking is now `disputed`; move a held payment to
    // `disputed` (clearing autoReleaseAt) and record the minimal dispute row.
    if (event.type === "open_dispute" && dispute) {
      const payment = await txPayments.findPaymentByBookingId(booking.id);
      if (payment && payment.state === "held") {
        const disputedState = transitionPayment(payment.state, { type: "dispute_opened" });
        await txPayments.updatePaymentState(payment.id, disputedState, {
          autoReleaseAt: null,
        });
      }
      const txDisputes = createDisputesRepository(tx);
      await txDisputes.insertDispute({
        bookingId: booking.id as string,
        openedBy: actor.userId,
        reason: dispute.reason,
        description: dispute.description,
      });
    }

    return { ...next, autoReleaseAt: scheduledAutoReleaseAt };
  });

  if (isCancelEvent && (updated.status === "cancelled" || updated.status === "refunded")) {
    await emitBookingEvent("booking/cancelled", {
      vendorId: booking.vendorId as string,
      dates: [
        booking.scheduledAt.toISOString().slice(0, 10),
        updated.scheduledAt.toISOString().slice(0, 10),
      ],
    });
  } else if (event.type === "reschedule_confirmed") {
    await emitBookingEvent("booking/rescheduled", {
      vendorId: booking.vendorId as string,
      dates: [
        booking.scheduledAt.toISOString().slice(0, 10),
        updated.scheduledAt.toISOString().slice(0, 10),
      ],
    });
  }

  if (event.type === "vendor_accept" || event.type === "vendor_decline" || event.type === "reschedule_proposed") {
    try {
      const notifRepo = createNotificationsRepository(db);
      if (event.type === "vendor_accept") {
        await notifRepo.insertNotification({
          userId: booking.customerId,
          channel: "in_app",
          type: "booking_accepted",
          payload: {
            title: "Booking accepted",
            body: "Your booking request was accepted. Complete payment to confirm your slot.",
            url: `/bookings/${booking.id as string}`,
          },
          readAt: null,
        });
      } else if (event.type === "vendor_decline") {
        await notifRepo.insertNotification({
          userId: booking.customerId,
          channel: "in_app",
          type: "booking_declined",
          payload: {
            title: "Booking declined",
            body: "Your booking request was declined by the provider.",
            url: `/bookings/${booking.id as string}`,
          },
          readAt: null,
        });
      } else {
        const isCustomerActor = (actor.userId as string) === (booking.customerId as string);
        const vendorProfile = await createVendorRepository(db).findVendorProfileById(
          booking.vendorId as string,
        );
        const targetUserId = isCustomerActor ? vendorProfile?.userId : booking.customerId;
        if (targetUserId) {
          await notifRepo.insertNotification({
            userId: targetUserId,
            channel: "in_app",
            type: "booking_reschedule_proposed",
            payload: {
              title: "New time proposed",
              body: "A new time was proposed for your booking.",
              url: isCustomerActor
                ? `/vendor/bookings/${booking.id as string}`
                : `/bookings/${booking.id as string}`,
            },
            readAt: null,
          });
        }
      }
    } catch (notifErr) {
      logger.warn("booking action in-app notification failed", {
        bookingId: booking.id,
        action: action.action,
        error: notifErr instanceof Error ? notifErr.message : String(notifErr),
      });
    }
  }

  // ── U15 post-commit hooks ────────────────────────────────────────────────

  if (event.type === "mark_complete" && updated.status === "vendor_complete" && autoReleaseAt) {
    try {
      await createNotificationsRepository(db).insertNotification({
        userId: booking.customerId,
        channel: "in_app",
        type: "booking_vendor_complete",
        payload: {
          title: "Service marked complete",
          body: "Your provider marked the service complete. Confirm completion or report an issue within 48 hours.",
          url: `/bookings/${booking.id as string}/completion`,
        },
        readAt: null,
      });
    } catch (notifErr) {
      logger.warn("mark_complete in-app notification failed", {
        bookingId: booking.id,
        error: notifErr instanceof Error ? notifErr.message : String(notifErr),
      });
    }

    // Schedule the delayed Inngest function best-effort after commit; the
    // deadline is already persisted in payments.auto_release_at (U30 backstop).
    try {
      await emitBookingEvent("booking/vendor-completed", {
        bookingId: booking.id as string,
        vendorId: booking.vendorId as string,
        customerId: booking.customerId as string,
        autoReleaseAt: autoReleaseAt.toISOString(),
      });
    } catch (err) {
      logger.warn("mark_complete post-commit hook failed", {
        bookingId: booking.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (event.type === "customer_confirm_complete" && updated.status === "completed") {
    // Release runs OUTSIDE the booking transaction (Decision 5, spec 15.md).
    // On failure the payment stays `held` and the 48h function retries.
    try {
      const releaseOutcome = await releaseHeldPayment({
        bookingId: booking.id as string,
        basis: "completion_confirm",
      });
      if (releaseOutcome.released && !releaseOutcome.alreadyReleased) {
        try {
          const vendorRepo = createVendorRepository(db);
          const identityRepo = createIdentityRepository(db);
          const [vendorProfile, service] = await Promise.all([
            vendorRepo.findVendorProfileById(booking.vendorId as string),
            vendorRepo.findServiceById(booking.serviceId as string),
          ]);
          const vendorUser = vendorProfile
            ? await identityRepo.findUserById(vendorProfile.userId)
            : null;
          if (vendorUser?.email) {
            await sendPayoutNotificationEmail({
              to: vendorUser.email,
              ...buildPayoutReleasedEmail({
                vendorName: vendorProfile?.businessName ?? "there",
                serviceTitle: service?.title ?? "your booking",
                bookingId: booking.id as string,
                vendorShareLabel: `£${(booking.vendorShare.amountMinor / 100).toFixed(2)}`,
                releasedByCustomerConfirmation: true,
              }),
            });
          }
        } catch (emailErr) {
          logger.warn("completion payout-released email failed", {
            bookingId: booking.id,
            error: emailErr instanceof Error ? emailErr.message : String(emailErr),
          });
        }
      }
    } catch (err) {
      logger.warn("completion release failed", {
        bookingId: booking.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // U17: emit booking/completed for the review-invite Inngest function.
    try {
      const vendorRepo = createVendorRepository(db);
      const svc = await vendorRepo.findServiceById(booking.serviceId as string);
      await emitBookingEvent("booking/completed", {
        bookingId: booking.id as string,
        customerId: booking.customerId as string,
        vendorId: booking.vendorId as string,
        serviceTitle: svc?.title ?? "your booking",
      });
    } catch (reviewInviteErr) {
      logger.warn("booking/completed emit failed", {
        bookingId: booking.id,
        error: reviewInviteErr instanceof Error ? reviewInviteErr.message : String(reviewInviteErr),
      });
    }
  }

  if (event.type === "open_dispute" && updated.status === "disputed" && dispute) {
    // Cancels the pending auto-release function.
    await emitBookingEvent("booking/disputed", {
      bookingId: booking.id as string,
      vendorId: booking.vendorId as string,
    });
    // U16: triggers the dispute SLA timer Inngest function.
    // We need the dispute ID — look it up from the disputes repo.
    try {
      const disputeRepo = createDisputesRepository(db);
      const openDispute = await disputeRepo.findOpenDisputeByBookingId(booking.id);
      if (openDispute) {
        await emitBookingEvent("dispute/opened", {
          disputeId: openDispute.id as string,
          bookingId: booking.id as string,
        });
      }
    } catch (err) {
      logger.warn("dispute/opened emit failed", {
        bookingId: booking.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    // Paused-payout emails to both parties (best-effort, never thrown).
    try {
      const vendorProfile = await createVendorRepository(db).findVendorProfileById(
        booking.vendorId as string,
      );
      const identityRepo = createIdentityRepository(db);
      const recipientIds = [
        booking.customerId as string,
        vendorProfile?.userId ?? null,
      ].filter((id): id is string => id !== null);
      const users = await Promise.all(
        recipientIds.map((id) => identityRepo.findUserById(asUserId(id))),
      );
      for (const user of users) {
        if (!user?.email) continue;
        await sendPayoutNotificationEmail({
          to: user.email,
          ...buildPayoutPausedEmail({
            bookingRef: booking.id as string,
            reason: dispute.reason,
          }),
        });
      }
    } catch (err) {
      logger.warn("dispute paused-payout email failed", {
        bookingId: booking.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { booking: updated, refundMinor: refund !== null ? refund.amountMinor : 0 };
}

function buildEventMetadata(action: BookingActionInput): BookingEventMetadata | undefined {
  if (action.action === "vendor_decline" || action.action === "vendor_cancel") {
    return action.reason ? { reason: action.reason } : undefined;
  }
  if (action.action === "reschedule_propose") {
    return {
      proposedAt: action.proposedAt,
      ...(action.note ? { note: action.note } : {}),
    };
  }
  if (action.action === "no_show") {
    return action.evidence ? { evidence: action.evidence } : undefined;
  }
  if (action.action === "reschedule_confirm") {
    return { confirmedAt: action.newScheduledAt, reason: "Reschedule confirmed" };
  }
  if (action.action === "open_dispute") {
    return { disputeReason: action.reason };
  }
  if (action.action === "customer_confirm_complete") {
    return { releaseBasis: "completion_confirm" };
  }
  return undefined;
}

// ── Refund preview ───────────────────────────────────────────────────────────

/**
 * Exact refund a hypothetical cancellation would receive right now, computed
 * from the booking's PINNED PolicyVersion (never "current" rules).
 */
export async function previewRefund(
  bookingId: string,
  viewer: { userId: string; vendorId?: string },
): Promise<{ refundMinor: number; cancelledBy: "customer" | "vendor" }> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const booking = await bookingRepo.findBookingById(asBookingId(bookingId));
  if (!booking) throw new AppError("NOT_FOUND", "Booking not found.", 404);

  const isCustomer = booking.customerId === (viewer.userId as UserId);
  const isVendor =
    viewer.vendorId !== undefined &&
    booking.vendorId === (asVendorId(viewer.vendorId) as VendorId);
  if (!isCustomer && !isVendor) {
    throw new AppError("FORBIDDEN", "Not a party to this booking.", 403);
  }

  const policy = await bookingRepo.findPolicyVersionById(booking.policyVersionId);
  if (!policy) throw new AppError("INTERNAL_ERROR", "Pinned policy version missing.", 500);

  const cancelledBy: "customer" | "vendor" = isCustomer ? "customer" : "vendor";
  const refund = computeRefund(booking, policy, new Date(), cancelledBy);
  return { refundMinor: refund.amountMinor, cancelledBy };
}

// ── Test-mode pay bridge ─────────────────────────────────────────────────────

export { isTestPaymentsEnabled };
import { isTestPaymentsEnabled } from "@/lib/payments-mode";

/**
 * Test-mode capture: create the payment row, mark it held, attach it to the
 * booking, and transition accepted → confirmed. U14 replaces this with real
 * Stripe capture through the payment FSM.
 */
export async function captureTestPayment(
  bookingId: string,
  customerId: string,
): Promise<Booking> {
  if (!isTestPaymentsEnabled() || (await getFeatureFlag("payments.protected_release", customerId))) {
    throw new AppError("CONFLICT", "Card payments are not enabled yet.", 409, {
      code: "payments_disabled",
    });
  }

  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const booking = await bookingRepo.findBookingById(asBookingId(bookingId));
  if (!booking) throw new AppError("NOT_FOUND", "Booking not found.", 404);
  if (booking.customerId !== (customerId as UserId)) {
    throw new AppError("FORBIDDEN", "This is not your booking.", 403);
  }
  if (booking.status !== "accepted") {
    throw new AppError(
      "INVALID_STATE_TRANSITION",
      `Cannot pay a booking in status ${booking.status}.`,
      409,
    );
  }

  return withTransaction(async (tx) => {
    const txBookingRepo = createBookingRepository(tx);
    const txPayments = createPaymentsRepository(tx);

    let payment = await txPayments.findPaymentByBookingId(booking.id);
    if (!payment) {
      payment = await txPayments.insertPayment({
        bookingId: booking.id,
        orderId: null,
        stripePaymentIntentId: null,
        amount: booking.grossPrice,
        vendorShare: booking.vendorShare,
        platformFee: booking.platformFee,
        state: "requires_payment",
      });
    }
    if (payment.state !== "held") {
      let nextState: PaymentState = payment.state;
      if (nextState === "requires_payment") {
        nextState = transitionPayment(nextState, {
          type: "intent_created",
          stripePaymentIntentId: "test_mode",
        });
      }
      if (nextState === "processing") {
        nextState = transitionPayment(nextState, { type: "payment_captured" });
      }
      payment = await txPayments.updatePaymentState(payment.id, nextState, {
        heldAt: new Date(),
      });
    }

    await txBookingRepo.attachPaymentToBooking(booking.id, payment.id);
    const result = await txBookingRepo.applyTransition({
      bookingId: booking.id,
      event: { type: "payment_captured", capturedVia: "test_mode" },
      actorId: asUserId(customerId),
      metadata: { capturedVia: "test_mode" },
    });
    return result.booking;
  });
}

// ── Fee preview (wizard review step) ─────────────────────────────────────────

export interface FeePreview {
  readonly model: "on_top" | "taken_out";
  readonly servicePriceMinor: number;
  readonly addOnsMinor: number;
  readonly grossMinor: number;
  readonly platformFeeMinor: number;
  readonly customerTotalMinor: number;
  readonly vendorShareMinor: number;
  readonly depositMinor: number | null;
}

/**
 * Server-side fee preview for the wizard — the client never re-implements
 * fee math (AD-07): computeFee is the only fee logic, and it is server-only.
 */
export async function feePreview(
  serviceId: string,
  selected: ReadonlyArray<{ id: string; quantity: number }>,
): Promise<FeePreview> {
  const svc = await loadActiveService(serviceId);
  const addOns = svc.addOns ?? [];
  let addOnsMinor = 0;
  for (const sel of selected) {
    const match = addOns.find((a) => a.id === sel.id);
    if (match) addOnsMinor += match.priceMinor * sel.quantity;
  }
  const gross = money(svc.price.amountMinor + addOnsMinor);
  const feeConfig = await getFeeConfigFromDb(createAdminRepository(getDb()));
  const waiver = await createPaymentsRepository(getDb()).findActiveFeeWaiverForVendor(
    asVendorId(svc.vendorId as string),
    new Date(),
  );
  const fee = computeFee(gross, feeConfig, waiver);
  return {
    model: feeConfig.model,
    servicePriceMinor: svc.price.amountMinor,
    addOnsMinor,
    grossMinor: gross.amountMinor,
    platformFeeMinor: fee.platformFee.amountMinor,
    customerTotalMinor: fee.customerTotal.amountMinor,
    vendorShareMinor: fee.vendorShare.amountMinor,
    depositMinor: svc.depositMinor,
  };
}

// ── Quotes ────────────────────────────────────────────────────────────────────

export async function createQuoteOrchestrated(
  customerId: string,
  input: QuoteCreateInput,
): Promise<{ quoteId: string }> {
  const vendorRepo = createVendorRepository(getDb());
  const vendor = await vendorRepo.findVendorProfileBySlug(input.vendorSlug);
  if (!vendor) throw new AppError("NOT_FOUND", "Vendor not found.", 404);

  const budgetMinor =
    input.request.budgetPounds !== undefined ? input.request.budgetPounds * 100 : undefined;

  const quote = await createQuoteRequest(getDb(), {
    customerId: asUserId(customerId),
    vendorId: asVendorId(vendor.id as string),
    request: {
      description: input.request.description,
      serviceId: input.serviceId,
      preferredDates: input.request.preferredDates,
      guestCount: input.request.guestCount,
      budget: budgetMinor,
    },
  });
  return { quoteId: quote.id };
}

export async function buildOrDeclineQuote(
  vendorId: string,
  quoteId: string,
  input: QuoteBuildInput,
): Promise<void> {
  if (input.kind === "build") {
    const lines: QuoteLines = QuoteLinesSchema.parse(
      input.lines.map((l) => ({
        description: l.description,
        amountMinor: l.amountPounds * 100,
      })),
    );
    await buildQuote(getDb(), { quoteId: asQuoteId(quoteId), vendorId: asVendorId(vendorId), lines });
  } else {
    await declineQuote(getDb(), {
      quoteId: asQuoteId(quoteId),
      vendorId: asVendorId(vendorId),
      reason: input.reason,
    });
  }
}

export async function declineQuoteAsCustomer(
  customerId: string,
  quoteId: string,
): Promise<void> {
  await customerDeclineQuote(getDb(), {
    quoteId: asQuoteId(quoteId),
    customerId: asUserId(customerId),
  });
}

/**
 * Customer accepts a built quote: creates the booking (model quote, entry
 * status accepted — awaiting payment) in one transaction, links the quote.
 */
export async function acceptQuoteOrchestrated(
  customerId: string,
  quoteId: string,
): Promise<{ bookingId: string }> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const vendorRepo = createVendorRepository(db);

  const quote = await bookingRepo.findQuoteById(asQuoteId(quoteId));
  if (!quote) throw new AppError("NOT_FOUND", "Quote not found.", 404);
  if (quote.customerId !== (customerId as UserId)) {
    throw new AppError("FORBIDDEN", "This quote belongs to another customer.", 403);
  }
  if (quote.state !== "quoted" || quote.total === null) {
    throw new AppError("CONFLICT", "Only a built quote can be accepted.", 409);
  }

  // Resolve the service the quote is for: the stored serviceId, else the
  // vendor's first active quote-model service.
  let serviceId = quote.request.serviceId ?? null;
  if (!serviceId) {
    const services = await vendorRepo.findActiveServicesByVendorId(quote.vendorId as string);
    const quoteService = services.find((s) => s.bookingModel === "quote") ?? services[0];
    if (!quoteService) {
      throw new AppError("CONFLICT", "This vendor has no bookable service.", 409);
    }
    serviceId = quoteService.id as string;
  }
  const svc = await loadActiveService(serviceId);
  const bookable = toBookableService(svc);

  const feeConfig = await getFeeConfigFromDb(createAdminRepository(db));
  const waiver = await createPaymentsRepository(db).findActiveFeeWaiverForVendor(
    quote.vendorId,
    new Date(),
  );
  const fee = computeFee(quote.total, feeConfig, waiver);
  const policy = await bookingRepo.findLatestPolicyVersion();
  if (!policy) throw new AppError("INTERNAL_ERROR", "No policy version configured.", 500);

  // Quote bookings are bespoke work — the slot is agreed with the vendor via
  // reschedule, so the initial scheduled time is the first preferred date
  // (noon UTC) or +14 days.
  const preferred = quote.request.preferredDates?.[0];
  const scheduledAt = preferred
    ? new Date(`${preferred}T12:00:00.000Z`)
    : new Date(Date.now() + 14 * 86_400_000);

  const booking = await withTransaction(async (tx) => {
    const created = await createBookingWithEvent(tx, {
      customerId: asUserId(customerId),
      service: { ...bookable, bookingModel: "quote" },
      scheduledAt,
      selectedAddOns: [],
      eventDetails: {
        notes: `From quote ${quote.id}: ${quote.request.description}`,
      },
      fee: {
        gross: quote.total as { amountMinor: number; currency: "GBP" },
        platformFee: fee.platformFee,
        vendorShare: fee.vendorShare,
      },
      policyVersionId: policy.id,
      quoteId: quote.id,
      nowUtc: new Date(),
    });
    await acceptQuoteDomain(tx, {
      quoteId: quote.id,
      customerId: asUserId(customerId),
      bookingId: created.id,
    });
    return created;
  });

  return { bookingId: booking.id };
}

// ── Rebook ────────────────────────────────────────────────────────────────────

export async function rebookDraft(
  bookingId: string,
  customerId: string,
): Promise<RebookResult> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const vendorRepo = createVendorRepository(db);

  const booking = await bookingRepo.findBookingById(asBookingId(bookingId));
  if (!booking || booking.customerId !== (customerId as UserId)) {
    throw new AppError("NOT_FOUND", "Booking not found.", 404);
  }

  const svc = await vendorRepo.findServiceById(booking.serviceId as string);
  const vendor = await vendorRepo.findVendorProfileById(booking.vendorId as string);
  const vendorUser = vendor
    ? await createIdentityRepository(db).findUserById(vendor.userId)
    : null;
  const vendorSuspended = vendorUser?.status === "suspended";

  return buildRebookDraft(
    booking,
    svc && svc.listingStatus === "active"
      ? {
          id: svc.id as string,
          vendorId: svc.vendorId as string,
          title: svc.title,
          priceMinor: svc.price.amountMinor,
          listingStatus: svc.listingStatus,
        }
      : null,
    vendorSuspended,
  );
}

export type { BookingRepository, DbExecutor };
