"use client";

import * as React from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { toast } from "@/lib/toast";

interface SafeguardingPolicyCardProps {
  accepted: boolean;
  acceptedAt: Date | null;
}

export function SafeguardingPolicyCard({ accepted, acceptedAt }: SafeguardingPolicyCardProps) {
  const [pending, setPending] = React.useState(false);
  const [localAccepted, setLocalAccepted] = React.useState(accepted);
  const [localAcceptedAt, setLocalAcceptedAt] = React.useState<Date | null>(acceptedAt);

  async function handleAccept() {
    setPending(true);
    try {
      const res = await fetch("/api/v1/vendor/verifications/accept-safeguarding-policy", {
        method: "PATCH",
      });
      const json = (await res.json()) as { ok: boolean; data?: { acceptedAt: string } };
      if (!json.ok) throw new Error("Failed to record acceptance");
      setLocalAccepted(true);
      setLocalAcceptedAt(new Date(json.data?.acceptedAt ?? Date.now()));
      toast.success("Safeguarding policy accepted");
    } catch {
      toast.error("Could not record policy acceptance. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-4 shadow-soft">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-leaf-50">
          <ShieldCheck className="size-4.5 text-leaf-700" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold text-ink">Safeguarding policy</p>
          <p className="mt-1 text-[12.5px] leading-[1.6] text-ink-2">
            Before accepting childcare bookings, you must have a written safeguarding policy in
            place. Servyn verifies your ID and current DBS certificate. Servyn does not supervise
            care or certify suitability.
          </p>
          <a
            href="/childcare-safeguarding"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-block text-[12px] font-medium text-leaf-700 hover:text-leaf-900"
          >
            What Servyn verifies and what it doesn&apos;t →
          </a>
        </div>
      </div>

      {localAccepted ? (
        <div className="mt-3 flex items-center gap-2 rounded-md border border-leaf-200 bg-leaf-50 px-3 py-2">
          <CheckCircle2 className="size-4 shrink-0 text-leaf-700" aria-hidden="true" />
          <p className="text-[12.5px] text-ink-2">
            Policy accepted
            {localAcceptedAt
              ? ` on ${localAcceptedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`
              : ""}
          </p>
        </div>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={handleAccept}
          className="mt-3 w-full rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Saving…" : "Accept safeguarding policy"}
        </button>
      )}
    </div>
  );
}
