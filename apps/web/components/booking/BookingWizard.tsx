"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft } from "lucide-react";
import {
  AddOnsStep,
  type SelectedAddOnState,
  type WizardAddOn,
} from "./AddOnsStep";
import { DateTimeSlotPicker } from "./DateTimeSlotPicker";
import { DetailsStep, type DetailsValue } from "./DetailsStep";
import { ReviewStep } from "./ReviewStep";
import { PriceBreakdownSheet } from "./PriceBreakdownSheet";
import { PolicyAcknowledgementDialog } from "./PolicyAcknowledgementDialog";
import { SlotTakenDialog } from "./SlotTakenDialog";
import { PaymentFailedDialog } from "./PaymentFailedDialog";
import { ProtectedPaymentPopover } from "./ProtectedPaymentPopover";
import { ChildcareDetailsStep } from "./ChildcareDetailsStep";
import { ParentalConsentDialog } from "./ParentalConsentDialog";
import type { ChildcareDetails } from "@servyn/shared";
import {
  createBookingAction,
  feePreviewAction,
  payBookingAction,
  type FeePreviewDto,
} from "@/app/(customer)/bookings/actions";

export interface BookingWizardProps {
  serviceId: string;
  serviceTitle: string;
  servicePriceMinor: number;
  durationMinutes: number;
  bookingModel: "request" | "instant";
  vendorName: string;
  vendorSlug: string;
  addOns: ReadonlyArray<WizardAddOn>;
  depositMinor: number | null;
  feeModel: "on_top" | "taken_out";
  testPaymentsEnabled: boolean;
  rebookAddOns: ReadonlyArray<{ id: string; quantity: number }>;
  rebookNotes: string | null;
  /** True when the service category has trust_tier = "enhanced" and the flag is on */
  isEnhancedTier?: boolean;
  /** Pre-selected ISO slot from /services/[slug] so Step 2 is skipped unless changed */
  initialSlot?: string | null;
}

const stepNamesFor = (isRequest: boolean, isEnhanced: boolean): string[] => [
  "Add-ons",
  "Date & time",
  "Details",
  ...(isEnhanced ? ["Child details"] : []),
  "Review",
  isRequest ? "Send request" : "Pay",
];

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function BookingWizard(props: BookingWizardProps) {
  const router = useRouter();
  const isRequestModel = props.bookingModel === "request";
  const isEnhanced = props.isEnhancedTier === true;

  const [step, setStep] = React.useState(() =>
    props.initialSlot && props.addOns.length === 0 ? 3 : 1,
  );
  const [selectedAddOns, setSelectedAddOns] = React.useState<SelectedAddOnState[]>(() =>
    props.rebookAddOns
      .map((r) => {
        const match = props.addOns.find((a) => a.id === r.id);
        return match
          ? { id: match.id, name: match.name, priceMinor: match.priceMinor, quantity: r.quantity }
          : null;
      })
      .filter((x): x is SelectedAddOnState => x !== null),
  );
  const [slot, setSlot] = React.useState<string | null>(props.initialSlot ?? null);
  const [details, setDetails] = React.useState<DetailsValue>({
    address: null,
    notes: props.rebookNotes ?? "",
    extras: { deliveryOption: "delivery", setUpPackDown: "", guestCount: "" },
  });
  const [childcareDetails, setChildcareDetails] = React.useState<ChildcareDetails | null>(null);
  const [childcareFormReady, setChildcareFormReady] = React.useState(false);
  const childcareSnapshotRef = React.useRef<
    | (() => {
        guardianName: string;
        children: { firstName: string; ageYears: number }[];
        ec: { name: string; phone: string } | null;
      })
    | null
  >(null);
  const [consentOpen, setConsentOpen] = React.useState(false);
  const [breakdown, setBreakdown] = React.useState<FeePreviewDto | null>(null);
  const [breakdownOpen, setBreakdownOpen] = React.useState(false);
  const [policyOpen, setPolicyOpen] = React.useState(false);
  const [policyAcked, setPolicyAcked] = React.useState(false);
  const [slotTakenOpen, setSlotTakenOpen] = React.useState(false);
  const [paymentFailedOpen, setPaymentFailedOpen] = React.useState(false);
  const [paymentFailedMessage, setPaymentFailedMessage] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [idempotencyKey] = React.useState(
    () =>
      (globalThis.crypto?.randomUUID?.() ?? `wiz-${Date.now()}-${Math.random()}`) as string,
  );

  // Step mapping: when enhanced, childcare step is step 4; review is step 5; pay is step 6
  // When standard: review is step 4; pay is step 5
  const CHILDCARE_STEP = 4; // only used when isEnhanced
  const REVIEW_STEP = isEnhanced ? 5 : 4;
  const PAY_STEP = isEnhanced ? 6 : 5;

  const stepNames = stepNamesFor(isRequestModel, isEnhanced);

  // canContinue: for the childcare step, also require the form itself to be valid
  const canContinue =
    (step === 1 && true) ||
    (step === 2 && slot !== null) ||
    (step === 3 && details.address !== null) ||
    (isEnhanced && step === CHILDCARE_STEP && childcareDetails?.parentalConsentGiven === true && childcareFormReady) ||
    (step === REVIEW_STEP && policyAcked) ||
    step === PAY_STEP;
  React.useEffect(() => {
    let cancelled = false;
    feePreviewAction(
      props.serviceId,
      selectedAddOns.map((a) => ({ id: a.id, quantity: a.quantity })),
    ).then((result) => {
      if (cancelled) return;
      if (result.ok) setBreakdown(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [props.serviceId, selectedAddOns]);

  const addOnsMinor = selectedAddOns.reduce(
    (sum, a) => sum + a.priceMinor * a.quantity,
    0,
  );
  const feeMinor = breakdown?.platformFeeMinor ?? 0;
  const totalMinor =
    breakdown?.customerTotalMinor ?? props.servicePriceMinor + addOnsMinor;

  async function submit() {
    if (!slot) return;
    setPending(true);
    setError(null);

    const address = details.address;
    const guestCount = details.extras.guestCount ? Number(details.extras.guestCount) : undefined;

    const createResult = await createBookingAction(
      {
        serviceId: props.serviceId,
        scheduledAt: slot,
        selectedAddOns: selectedAddOns.map((a) => ({ id: a.id, quantity: a.quantity })),
        eventDetails: {
          notes: details.notes || undefined,
          ...(address ? { address } : {}),
          selectedAddOns: selectedAddOns.map((a) => ({ id: a.id, quantity: a.quantity })),
          ...(guestCount && Number.isFinite(guestCount) ? { guestCount } : {}),
          deliveryOption: details.extras.deliveryOption,
          ...(details.extras.setUpPackDown ? { setUpPackDown: details.extras.setUpPackDown } : {}),
        },
        ...(isEnhanced && childcareDetails ? { childcareDetails } : {}),
      },
      idempotencyKey,
    );

    if (!createResult.ok) {
      setPending(false);
      if (createResult.error.details && createResult.error.details["code"] === "slot_taken") {
        setSlotTakenOpen(true);
        return;
      }
      setError(createResult.error.message);
      return;
    }

    const bookingId = createResult.data.bookingId;

    if (isRequestModel || !props.testPaymentsEnabled) {
      setPending(false);
      router.push(`/bookings/${bookingId}/confirmation`);
      return;
    }

    // Instant model + test payments: capture, then confirm.
    const payResult = await payBookingAction(bookingId);
    setPending(false);
    if (!payResult.ok) {
      setPaymentFailedMessage(payResult.error.message);
      setPaymentFailedOpen(true);
      return;
    }
    router.push(`/bookings/${bookingId}/confirmation`);
  }

  return (
    <div className="mx-auto w-full max-w-[640px]">
      {/* Stepper */}
      <ol className="mb-8 flex items-center justify-between gap-1">
        {stepNames.map((name, i) => {
          const n = i + 1;
          const isActive = n === step;
          const isDone = n < step;
          return (
            <li key={name} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                disabled={!isDone}
                onClick={() => {
                  if (isDone) setStep(n);
                }}
                className={`flex size-6 shrink-0 items-center justify-center rounded-full border text-[11.5px] font-semibold ${
                  isDone
                    ? "cursor-pointer border-leaf-200 bg-leaf-50 text-leaf-700 hover:bg-leaf-100"
                    : isActive
                      ? "border-gold-500 bg-gold-50 text-ink"
                      : "border-line-2 bg-surface-2 text-mut"
                }`}
                aria-label={`Step ${n}: ${name}`}
              >
                {isDone ? <Check className="size-3.5" aria-hidden /> : n}
              </button>
              <span
                className={`hidden text-[12px] font-semibold sm:block ${
                  isActive ? "text-ink" : "text-mut"
                }`}
              >
                {name}
              </span>
              {n < stepNames.length ? (
                <span className="h-px flex-1 bg-line" aria-hidden />
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="rounded-lg border border-line bg-surface p-6 shadow-soft sm:p-8">
        {step === 1 ? (
          <div>
            <h2 className="font-serif text-[1.35rem] font-semibold leading-tight text-ink">
              {props.serviceTitle}
            </h2>
            <p className="mt-1 text-[13px] text-mut">
              {props.vendorName} · {props.durationMinutes} mins · from{" "}
              {pence(props.servicePriceMinor)}
            </p>
            <div className="mt-5">
              <AddOnsStep
                addOns={props.addOns}
                selected={selectedAddOns}
                onChange={setSelectedAddOns}
              />
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div>
            <h2 className="font-serif text-[1.35rem] font-semibold leading-tight text-ink">
              Pick a date and time
            </h2>
            <p className="mt-1 mb-5 text-[13px] text-mut">
              Live availability for {props.vendorName} (times shown in UTC).
            </p>
            <DateTimeSlotPicker
              serviceId={props.serviceId}
              selected={slot}
              onSelect={setSlot}
            />
          </div>
        ) : null}

        {step === 3 ? (
          <div>
            <h2 className="font-serif text-[1.35rem] font-semibold leading-tight text-ink">
              Your details
            </h2>
            <p className="mt-1 mb-5 text-[13px] text-mut">
              Where the service takes place and anything the vendor should know.
            </p>
            <DetailsStep
              value={details}
              onChange={setDetails}
              vendorName={props.vendorName}
              depositMinor={props.depositMinor}
            />
          </div>
        ) : null}

        {isEnhanced && step === CHILDCARE_STEP ? (
          <div>
            <h2 className="font-serif text-[1.35rem] font-semibold leading-tight text-ink">
              Child details
            </h2>
            <p className="mt-1 mb-5 text-[13px] text-mut">
              Required for childcare bookings. Parental consent is collected before you review.
            </p>
            <ChildcareDetailsStep
              value={childcareDetails}
              onChange={setChildcareDetails}
              vendorName={props.vendorName}
              onValidityChange={setChildcareFormReady}
              snapshotRef={childcareSnapshotRef}
            />
            {!childcareDetails?.parentalConsentGiven && (
              <button
                type="button"
                disabled={!childcareFormReady}
                onClick={() => setConsentOpen(true)}
                className="mt-5 w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {childcareFormReady
                  ? "Confirm consent and continue"
                  : "Complete the form above to continue"}
              </button>
            )}
          </div>
        ) : null}

        {step === REVIEW_STEP ? (
          <div>
            <h2 className="font-serif text-[1.35rem] font-semibold leading-tight text-ink">
              Review your booking
            </h2>
            <p className="mt-1 mb-5 text-[13px] text-mut">
              Check everything before {isRequestModel ? "sending the request" : "paying"}.
            </p>
            <ReviewStep
              serviceTitle={props.serviceTitle}
              vendorName={props.vendorName}
              scheduledLabel={
                slot
                  ? new Date(slot).toLocaleString("en-GB", {
                      dateStyle: "full",
                      timeStyle: "short",
                      timeZone: "UTC",
                    })
                  : ""
              }
              addressLabel={
                details.address
                  ? `${details.address.line1}, ${details.address.city} ${details.address.postcode}`
                  : null
              }
              addOnLabels={selectedAddOns.map((a) => a.name)}
              totalMinor={totalMinor}
              feeMinor={feeMinor}
              feeLabel={
                props.feeModel === "on_top"
                  ? "Servyn booking fee (added on top)"
                  : "Included Servyn fee"
              }
              onOpenBreakdown={() => setBreakdownOpen(true)}
            />
            {!policyAcked ? (
              <button
                type="button"
                onClick={() => setPolicyOpen(true)}
                className="mt-5 w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
              >
                Review cancellation terms
              </button>
            ) : (
              <p className="mt-5 flex items-center gap-2 rounded-md border border-leaf-200 bg-leaf-50 px-3 py-2.5 text-[13px] text-ink-2">
                <Check className="size-4 text-leaf-700" aria-hidden />
                Cancellation terms accepted.
              </p>
            )}
            <div className="mt-4">
              <ProtectedPaymentPopover />
            </div>
          </div>
        ) : null}

        {step === PAY_STEP ? (
          <div>
            <h2 className="font-serif text-[1.35rem] font-semibold leading-tight text-ink">
              {isRequestModel
                ? "Send your booking request"
                : props.testPaymentsEnabled
                  ? "Pay (test mode)"
                  : "Confirm your booking"}
            </h2>
            <p className="mt-1 text-[13.5px] leading-[1.55] text-ink-2">
              {isRequestModel
                ? `${props.vendorName} will accept or decline your request. You only pay once they accept.`
                : props.testPaymentsEnabled
                  ? "This deployment runs in test mode — no money moves. Your booking will be confirmed immediately."
                  : "Card payments are not enabled yet. Your booking will be created as awaiting payment."}
            </p>
            {props.testPaymentsEnabled && !isRequestModel ? (
              <div className="mt-5 rounded-md border border-gold-300 bg-gold-50 p-4">
                <p className="text-[13px] font-semibold text-ink">
                  Card area (Stripe.js arrives in U14)
                </p>
                <p className="mt-1 text-[12.5px] text-ink-2">
                  Test payment: {pence(totalMinor)} — no money has moved or will move.
                </p>
              </div>
            ) : null}
            <div className="mt-6 flex items-baseline justify-between rounded-md bg-leaf-900 p-4">
              <span className="text-[13px] font-semibold text-cream">Total</span>
              <span className="font-serif text-[1.4rem] font-semibold text-gold-300">
                {pence(totalMinor)}
              </span>
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="mt-4 rounded-md border border-danger/30 bg-blush px-3 py-2 text-[13px] text-blush-d">
            {error}
          </p>
        ) : null}

        {/* Nav */}
        <div className="mt-8 flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]"
            >
              <ChevronLeft className="size-4" aria-hidden />
              Back
            </button>
          ) : (
            <span />
          )}

          {step < PAY_STEP ? (
            <button
              type="button"
              disabled={!canContinue}
              onClick={() =>
                setStep((s) => (s === 1 && slot !== null ? 3 : s + 1))
              }
              className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              disabled={pending || (step === PAY_STEP && !slot)}
              onClick={submit}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending
                ? "Working…"
                : isRequestModel
                  ? "Send request"
                  : props.testPaymentsEnabled
                    ? `Pay ${pence(totalMinor)} (test)`
                    : "Create booking"}
            </button>
          )}
        </div>
      </div>

      <PriceBreakdownSheet
        open={breakdownOpen}
        onOpenChange={setBreakdownOpen}
        serviceTitle={props.serviceTitle}
        servicePriceMinor={props.servicePriceMinor}
        addOnLines={selectedAddOns.map((a) => ({
          label: a.quantity > 1 ? `${a.name} × ${a.quantity}` : a.name,
          minor: a.priceMinor * a.quantity,
        }))}
        feeLabel={
          props.feeModel === "on_top"
            ? "Servyn booking fee (added on top)"
            : "Included Servyn fee"
        }
        feeMinor={feeMinor}
        feeModel={props.feeModel}
        totalMinor={totalMinor}
      />

      <PolicyAcknowledgementDialog
        open={policyOpen}
        onOpenChange={setPolicyOpen}
        onAcknowledge={() => {
          setPolicyAcked(true);
          setPolicyOpen(false);
        }}
      />

      {isEnhanced && (
        <ParentalConsentDialog
          open={consentOpen}
          onOpenChange={setConsentOpen}
          vendorName={props.vendorName}
          onConfirm={(consentGivenAt) => {
            // Build the complete childcareDetails from the form snapshot so we
            // never advance with blank guardian/children/emergency contact.
            const snap = childcareSnapshotRef.current?.();
            if (!snap || !snap.guardianName || snap.children.length === 0 || !snap.ec) return;
            setChildcareDetails({
              guardianName: snap.guardianName,
              emergencyContactName: snap.ec.name,
              emergencyContactPhone: snap.ec.phone,
              children: snap.children,
              parentalConsentGiven: true,
              consentGivenAt,
            });
            // Auto-advance past childcare step once consent is given with valid data
            if (step === CHILDCARE_STEP) {
              setStep(REVIEW_STEP);
            }
          }}
        />
      )}

      <SlotTakenDialog
        open={slotTakenOpen}
        onOpenChange={setSlotTakenOpen}
        onPickAnother={() => setStep(2)}
      />

      <PaymentFailedDialog
        open={paymentFailedOpen}
        onOpenChange={setPaymentFailedOpen}
        message={paymentFailedMessage}
        onRetry={submit}
      />
    </div>
  );
}
