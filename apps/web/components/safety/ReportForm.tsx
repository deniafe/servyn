"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { toast } from "@/lib/toast";

const REASONS = [
  { value: "spam", label: "Spam" },
  { value: "misleading", label: "Misleading information" },
  { value: "offensive", label: "Offensive content" },
  { value: "harassment", label: "Harassment" },
  { value: "fake", label: "Fake or inauthentic" },
  { value: "inappropriate_content", label: "Inappropriate content" },
  { value: "other", label: "Other" },
] as const;

type Reason = (typeof REASONS)[number]["value"];

const KIND_LABELS: Record<string, string> = {
  vendor: "Vendor",
  listing: "Listing",
  review: "Review",
  message: "Conversation",
  user: "User",
};

function safeReturnUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw).trim();
    if (!decoded.startsWith("/") || decoded.startsWith("//") || /[\r\n\0]/.test(decoded)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

interface Props {
  isSignedIn: boolean;
  kind: string | undefined;
  subjectId: string | undefined;
  returnUrl: string | undefined;
}

export function ReportForm({ isSignedIn, kind, subjectId, returnUrl }: Props) {
  const [reason, setReason] = React.useState<Reason | "">("");
  const [detail, setDetail] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [fieldError, setFieldError] = React.useState<string | null>(null);

  const kindLabel = kind ? (KIND_LABELS[kind] ?? kind) : "content";
  const safeBackUrl = safeReturnUrl(returnUrl);
  const signInUrl = `/sign-in?redirect_url=${encodeURIComponent(`/report${kind ? `?kind=${kind}` : ""}${subjectId ? `&id=${subjectId}` : ""}`)}`;

  if (!isSignedIn) {
    return (
      <div className="rounded-lg border border-line bg-surface-2 p-6 text-center">
        <p className="mb-1 font-serif text-[1.1rem] font-semibold text-ink">Sign in to report</p>
        <p className="mb-5 text-[13.5px] text-mut">
          You need an account to submit a report.
        </p>
        <Link
          href={signInUrl}
          className="inline-flex rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold transition-opacity hover:opacity-90"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="rounded-lg border border-leaf-200 bg-leaf-50 p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-leaf-600" aria-hidden="true" />
          <div>
            <p className="font-semibold text-ink">Report received</p>
            <p className="mt-1 text-[13.5px] text-mut">
              Our team reviews all reports within 48 hours. Thank you for helping keep
              Servyn safe.
            </p>
            {safeBackUrl && (
              <Link
                href={safeBackUrl}
                className="mt-3 inline-block text-[13px] font-medium text-leaf-700 hover:text-leaf-900"
              >
                ← Go back
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldError(null);

    if (!reason) {
      setFieldError("Please select a reason.");
      return;
    }
    if (!kind || !subjectId) {
      setFieldError("Missing report subject. Please return to the previous page and try again.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectKind: kind,
          subjectId,
          reason,
          detail: detail.trim() || undefined,
        }),
      });

      if (res.status === 429) {
        toast.error("You've submitted several reports recently. Please wait before submitting another.");
        return;
      }

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setFieldError(data.error?.message ?? "Something went wrong. Please try again.");
        return;
      }

      setSubmitted(true);
    } catch {
      setFieldError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Subject */}
      {kind && subjectId && (
        <div className="rounded-md border border-line bg-surface-2 px-4 py-3 text-[13px] text-mut">
          Reporting <strong className="text-ink">{kindLabel}</strong> (ID:{" "}
          <span className="tabular-nums text-[12px]">{subjectId.slice(0, 16)}</span>)
        </div>
      )}

      {/* Reason */}
      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold text-ink">
          Reason <span className="text-blush-d">*</span>
        </legend>
        <div className="space-y-2">
          {REASONS.map(({ value, label }) => (
            <label
              key={value}
              className={`flex cursor-pointer items-center gap-3 rounded-md border px-4 py-2.5 transition-colors ${
                reason === value
                  ? "border-gold-500 bg-gold-50"
                  : "border-line bg-surface-2 hover:border-line-2"
              }`}
            >
              <input
                type="radio"
                name="reason"
                value={value}
                checked={reason === value}
                onChange={() => setReason(value)}
                className="accent-leaf-700"
              />
              <span className="text-[13.5px] text-ink">{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Optional detail */}
      <div>
        <label className="mb-1.5 block text-[13px] font-semibold text-ink" htmlFor="report-detail">
          Additional details{" "}
          <span className="font-normal text-mut">(optional)</span>
        </label>
        <textarea
          id="report-detail"
          value={detail}
          onChange={(e) => setDetail(e.target.value.slice(0, 1000))}
          rows={4}
          placeholder="Describe what happened…"
          className="w-full resize-y rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[13.5px] text-ink placeholder:text-mut focus:border-gold-500 focus:outline-none"
        />
        <p className={`mt-1 text-right text-[11px] ${detail.length > 900 ? "text-blush-d" : "text-mut"}`}>
          {detail.length}/1000
        </p>
      </div>

      {fieldError && (
        <p className="text-[12.5px] text-blush-d" role="alert">
          {fieldError}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-[14px] font-semibold text-gold-ink shadow-gold transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
      >
        {submitting ? "Submitting…" : "Submit report"}
      </button>

      <p className="text-center text-[12px] text-mut">
        Reports do not remove content immediately. Our team reviews all reports within 48 hours.
      </p>
    </form>
  );
}
