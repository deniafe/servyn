"use client";

import * as React from "react";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { Lock } from "lucide-react";

let stripePromise: ReturnType<typeof loadStripe> | null = null;
function getStripePromise() {
  if (!stripePromise) {
    const key = process.env["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"] ?? "";
    stripePromise = loadStripe(key);
  }
  return stripePromise;
}

function BookingStripePaymentForm({
  bookingId,
  amountLabel,
  clientSecret,
  onCancel,
}: {
  bookingId: string;
  amountLabel: string;
  clientSecret: string;
  onCancel: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setError(null);
    setSubmitting(true);

    try {
      const { error: submitError } = await elements.submit();
      if (submitError) {
        setError(submitError.message ?? "Please check your payment details.");
        setSubmitting(false);
        return;
      }

      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const confirmResult = await stripe.confirmPayment({
        elements,
        clientSecret,
        confirmParams: {
          return_url: `${origin}/bookings/${encodeURIComponent(bookingId)}/confirmation`,
        },
      });

      if (confirmResult.error) {
        setError(
          confirmResult.error.message ?? "Payment failed. Please check your card details.",
        );
        setSubmitting(false);
      }
    } catch {
      setError("Something went wrong while confirming payment. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      <PaymentElement />
      {error && (
        <p className="rounded-md bg-blush px-3 py-2 text-[13px] font-semibold text-blush-d">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={!stripe || submitting}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
        >
          <Lock className="size-4" aria-hidden="true" />
          {submitting ? "Processing payment…" : `Pay ${amountLabel}`}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className="cursor-pointer rounded-full border border-line-2 bg-surface-2 px-4 py-2.5 text-[13px] font-medium text-ink-2 hover:border-leaf-500 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function BookingStripePaymentPanel({
  bookingId,
  amountLabel,
  onClose,
}: {
  bookingId: string;
  amountLabel: string;
  onClose: () => void;
}) {
  const [clientSecret, setClientSecret] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const hasPublishableKey = Boolean(process.env["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"]);

  React.useEffect(() => {
    if (!hasPublishableKey) return;
    let cancelled = false;
    async function initPayment() {
      setLoading(true);
      setError(null);
      try {
        const key =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? `booking-pay-${bookingId}-${crypto.randomUUID()}`
            : `booking-pay-${bookingId}-${Date.now()}`;
        const res = await fetch(`/api/v1/bookings/${encodeURIComponent(bookingId)}/pay`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": key,
          },
          body: JSON.stringify({}),
        });
        const raw: unknown = await res.json().catch(() => null);
        if (cancelled) return;
        const ok = typeof raw === "object" && raw !== null && "ok" in raw && raw.ok === true;
        const secret =
          ok &&
          "data" in raw &&
          typeof raw.data === "object" &&
          raw.data !== null &&
          "clientSecret" in raw.data &&
          typeof raw.data.clientSecret === "string"
            ? raw.data.clientSecret
            : null;
        if (!res.ok || !secret) {
          const errMsg =
            typeof raw === "object" &&
            raw !== null &&
            "error" in raw &&
            typeof raw.error === "object" &&
            raw.error !== null &&
            "message" in raw.error &&
            typeof raw.error.message === "string"
              ? raw.error.message
              : "Could not initialise card payment.";
          setError(errMsg);
          setLoading(false);
          return;
        }
        setClientSecret(secret);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError("Network error while preparing card payment.");
          setLoading(false);
        }
      }
    }
    void initPayment();
    return () => {
      cancelled = true;
    };
  }, [bookingId, hasPublishableKey]);

  if (!hasPublishableKey) {
    return (
      <div className="rounded-lg border border-line bg-surface-2 p-4 text-[13px] text-blush-d">
        Card payments are not configured in this environment.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-line bg-surface-2 p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h3 className="font-serif text-[1rem] font-semibold text-ink">
            Complete protected payment
          </h3>
          <p className="text-[12.5px] text-mut">
            Your payment is held safely until your service is complete.
          </p>
        </div>
      </div>

      {loading && (
        <div className="h-32 animate-pulse rounded-md bg-surface" />
      )}

      {error && (
        <div className="space-y-3">
          <p className="rounded-md bg-blush px-3 py-2 text-[13px] font-semibold text-blush-d">
            {error}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-line-2 bg-surface px-4 py-2 text-[13px] font-medium text-ink-2"
          >
            Close
          </button>
        </div>
      )}

      {!loading && !error && clientSecret && (
        <Elements
          stripe={getStripePromise()}
          options={{
            clientSecret,
            appearance: { theme: "stripe" },
          }}
        >
          <BookingStripePaymentForm
            bookingId={bookingId}
            amountLabel={amountLabel}
            clientSecret={clientSecret}
            onCancel={onClose}
          />
        </Elements>
      )}
    </div>
  );
}
