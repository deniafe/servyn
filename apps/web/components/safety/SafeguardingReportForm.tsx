"use client";

import * as React from "react";
import { TurnstileWidget } from "@/components/observability/TurnstileWidget";

interface SafeguardingReportFormProps {
  bookingId?: string;
  userEmail: string;
}

export function SafeguardingReportForm({ bookingId, userEmail }: SafeguardingReportFormProps) {
  const [bId, setBId] = React.useState(bookingId ?? "");
  const [description, setDescription] = React.useState("");
  const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!bId.trim() || description.trim().length < 10) return;
    if (!turnstileToken) {
      setError("Please complete the security check.");
      return;
    }
    setPending(true);
    setError(null);

    try {
      const res = await fetch("/api/v1/safeguarding-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: bId.trim(),
          description: description.trim(),
          turnstileToken,
        }),
      });

      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!json.ok) {
        setError(json.error?.message ?? "Failed to submit report.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Could not submit report. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (submitted) {
    return (
      <div className="rounded-lg border border-leaf-200 bg-leaf-50 p-6 text-center">
        <p className="font-serif text-[1.2rem] font-semibold text-ink">Report received</p>
        <p className="mt-2 text-[13.5px] text-ink-2">
          Your report has been received. Our safety team will review it. We&apos;ll contact you
          at <strong>{userEmail}</strong> if we need more information.
        </p>
        <p className="mt-3 text-[12px] text-mut">
          If a child is at immediate risk, call{" "}
          <strong>999</strong>.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="sg-booking-id" className="block text-[12.5px] font-semibold text-ink-2">
          Booking reference
        </label>
        <input
          id="sg-booking-id"
          type="text"
          value={bId}
          onChange={(e) => setBId(e.target.value)}
          placeholder="Booking ID from your booking detail page"
          disabled={!!bookingId}
          className="mt-1 w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink outline-none focus:border-gold-500 focus:bg-surface disabled:opacity-70"
        />
      </div>

      <div>
        <label
          htmlFor="sg-description"
          className="block text-[12.5px] font-semibold text-ink-2"
        >
          Describe the concern
        </label>
        <p className="mb-1 text-[11.5px] text-mut">
          Please include what happened, when, and any relevant context. Minimum 10 characters.
          Do not include full names of children.
        </p>
        <textarea
          id="sg-description"
          rows={6}
          maxLength={5000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the safeguarding concern in as much detail as you can…"
          className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink outline-none focus:border-gold-500 focus:bg-surface"
        />
        <p className="mt-0.5 text-right text-[11.5px] text-mut">
          {description.length}/5000
        </p>
      </div>

      {/* Cloudflare Turnstile — required before submission */}
      <TurnstileWidget onToken={setTurnstileToken} />

      {error && (
        <p className="rounded-md border border-danger/30 bg-blush px-3 py-2 text-[13px] text-blush-d">
          {error}
        </p>
      )}

      <div className="rounded-md border border-line-2 bg-surface-2 px-3.5 py-3 text-[12px] text-mut">
        Your report will be reviewed by Servyn&apos;s safety team. Reports are retained for
        an extended period as required for safeguarding records. If a child is at immediate
        risk, call <strong>999</strong> first.
      </div>

      <button
        type="submit"
        disabled={pending || !bId.trim() || description.trim().length < 10 || !turnstileToken}
        className="w-full rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Submitting…" : "Submit safeguarding report"}
      </button>
    </form>
  );
}
