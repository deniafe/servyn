"use client";

import React from "react";
import { CheckCircle, AlertTriangle, ExternalLink, ArrowRight, Loader2 } from "lucide-react";
import type { ConnectStatusDto } from "@servyn/shared";

// ── Stripe field → human label map ───────────────────────────────────────────

const REQUIREMENT_LABELS: Record<string, string> = {
  "individual.verification.document": "Government ID document",
  "individual.verification.additional_document": "Additional verification document",
  "individual.dob.day": "Date of birth",
  "individual.dob.month": "Date of birth",
  "individual.dob.year": "Date of birth",
  "individual.first_name": "Legal first name",
  "individual.last_name": "Legal last name",
  "individual.email": "Email address",
  "individual.phone": "Phone number",
  "individual.address.line1": "Street address",
  "individual.address.city": "City",
  "individual.address.postal_code": "Postcode",
  "individual.address.state": "County",
  "individual.address.country": "Country",
  "business_profile.mcc": "Business category",
  "business_profile.url": "Website or social media URL",
  "external_account": "Bank account for payouts",
  "tos_acceptance.date": "Stripe Terms of Service acceptance",
  "tos_acceptance.ip": "Stripe Terms of Service acceptance",
};

function humanLabel(field: string): string {
  return REQUIREMENT_LABELS[field] ?? field.replace(/[._]/g, " ");
}

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  initialStatus: ConnectStatusDto;
}

export function ConnectOnboardingClient({ initialStatus }: Props) {
  const [status, setStatus] = React.useState<ConnectStatusDto>(initialStatus);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Refresh live requirements for connected-but-incomplete accounts
  React.useEffect(() => {
    if (!initialStatus.connected || (initialStatus.chargesEnabled && initialStatus.payoutsEnabled)) {
      return;
    }
    let active = true;
    fetch("/api/v1/vendor/connect/status")
      .then((res) => (res.ok ? (res.json() as Promise<{ ok: boolean; data?: ConnectStatusDto }>) : null))
      .then((json) => {
        if (active && json?.ok && json.data) {
          setStatus(json.data);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [initialStatus.connected, initialStatus.chargesEnabled, initialStatus.payoutsEnabled]);

  async function handleSetupPayments() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/vendor/connect/onboard", { method: "POST" });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { url: string };
        error?: { message: string };
      };
      if (json.ok && json.data?.url) {
        window.location.href = json.data.url;
      } else {
        setError(json.error?.message ?? "Could not start Stripe setup. Please try again.");
        setLoading(false);
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
      setLoading(false);
    }
  }

  // ── Not connected ──────────────────────────────────────────────────────────
  if (!status.connected) {
    return (
      <div className="space-y-5">
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <div className="mb-3 flex items-start gap-3">
            <div className="mt-0.5 size-9 shrink-0 rounded-full bg-leaf-50 flex items-center justify-center">
              <svg
                viewBox="0 0 24 24"
                className="size-5 text-leaf-700"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z"
                />
              </svg>
            </div>
            <div>
              <h2 className="font-serif text-[1.1rem] font-semibold text-ink">
                Set up protected payments
              </h2>
              <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">
                To receive protected payments from customers, connect a Stripe account. Stripe
                handles all card processing and runs identity verification — your customers&apos;
                card details never touch Servyn&apos;s servers.
              </p>
            </div>
          </div>

          <ul className="mb-5 space-y-1.5 text-[13px] text-ink-2">
            {[
              "Payments held securely until service completion",
              "Automatic payouts to your bank account",
              "Full dispute protection and chargeback handling",
            ].map((point) => (
              <li key={point} className="flex items-center gap-2">
                <CheckCircle className="size-4 shrink-0 text-leaf-500" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>

          {error && (
            <p className="mb-4 rounded-md border border-blush bg-blush px-4 py-2.5 text-[13px] text-blush-d">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={handleSetupPayments}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowRight className="size-4" aria-hidden="true" />
            )}
            {loading ? "Redirecting to Stripe…" : "Set up payments"}
          </button>
        </div>

        <p className="text-[12px] text-mut">
          Servyn uses Stripe Connect to process payments. By setting up payments you agree to
          Stripe&apos;s{" "}
          <a
            href="https://stripe.com/gb/connect-account/legal"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Connected Account Agreement
          </a>
          .
        </p>
      </div>
    );
  }

  // ── Connected but incomplete ───────────────────────────────────────────────
  if (!status.chargesEnabled || !status.payoutsEnabled) {
    const requirements = status.requirementsCurrentlyDue ?? [];
    const uniqueLabels = [...new Set(requirements.map(humanLabel))];

    return (
      <div className="space-y-5">
        <div className="rounded-lg border border-gold-300 bg-gold-50 p-5 shadow-soft">
          <div className="mb-3 flex items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-butter px-3 py-0.5 text-[11.5px] font-semibold text-butter-d">
              <AlertTriangle className="mr-1.5 size-3.5" aria-hidden="true" />
              Action required
            </span>
          </div>
          <h2 className="mb-1 font-serif text-[1.1rem] font-semibold text-ink">
            Complete your Stripe account
          </h2>
          <p className="mb-4 text-[13.5px] text-ink-2">
            {status.detailsSubmitted
              ? "Stripe is reviewing your account. No action needed unless you hear from them directly."
              : "Your payment account setup is incomplete. Please provide the missing information to start receiving payments."}
          </p>

          {uniqueLabels.length > 0 && (
            <ul className="mb-4 space-y-1.5 text-[13px] text-ink-2">
              {uniqueLabels.map((label) => (
                <li key={label} className="flex items-center gap-2">
                  <AlertTriangle className="size-3.5 shrink-0 text-gold-600" aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          )}

          {error && (
            <p className="mb-4 rounded-md border border-blush bg-blush px-4 py-2.5 text-[13px] text-blush-d">
              {error}
            </p>
          )}

          {!status.detailsSubmitted && (
            <button
              type="button"
              onClick={handleSetupPayments}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="size-4" aria-hidden="true" />
              )}
              {loading ? "Redirecting to Stripe…" : "Continue setup"}
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── Fully active ───────────────────────────────────────────────────────────
  return (
    <div className="rounded-lg border border-leaf-200 bg-leaf-50 p-5 shadow-soft">
      <div className="mb-3 flex items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-mint px-3 py-0.5 text-[11.5px] font-semibold text-mint-d">
          <CheckCircle className="mr-1.5 size-3.5" aria-hidden="true" />
          Active
        </span>
      </div>
      <h2 className="mb-1 font-serif text-[1.1rem] font-semibold text-ink">
        Payments enabled
      </h2>
      <p className="mb-4 text-[13.5px] text-ink-2">
        Your Stripe account is connected and active. Customers can pay through Servyn and you will
        receive payouts after service completion.
      </p>

      <a
        href="https://connect.stripe.com/express_login"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface px-5 py-2.5 text-[13.5px] font-medium text-ink hover:border-leaf-500 hover:bg-leaf-50"
      >
        <ExternalLink className="size-4" aria-hidden="true" />
        View Stripe dashboard
      </a>
    </div>
  );
}
