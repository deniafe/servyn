"use client";

import * as React from "react";
import { vendorBookingAction } from "@/app/(vendor)/vendor/booking-actions";

export interface VendorRequestItem {
  readonly id: string;
  readonly status: string;
  readonly scheduledAtIso: string;
  readonly durationMinutes: number;
  readonly grossMinor: number;
  readonly vendorShareMinor: number;
  readonly customerName: string;
  readonly serviceTitle: string;
  readonly notes: string | null;
  readonly outstandingRescheduleProposal: string | null;
  readonly proposalFromCustomer: boolean;
  /** U15: payment state for this booking's payment row (null when unpaid). */
  readonly paymentState: string | null;
  /** U15: ISO auto-release deadline (null when not scheduled). */
  readonly autoReleaseAtIso: string | null;
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function formatUtc(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

function formatDeadline(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

function RequestRow({ item }: { item: VendorRequestItem }) {
  const [pending, setPending] = React.useState(false);
  const [declineOpen, setDeclineOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  async function run(
    action: Parameters<typeof vendorBookingAction>[1],
  ) {
    setPending(true);
    setError(null);
    const res = await vendorBookingAction(item.id, action);
    setPending(false);
    if (!res.ok) setError(res.error.message);
    else setDeclineOpen(false);
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-serif text-[1.05rem] font-semibold text-ink">
              {item.serviceTitle}
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                item.status === "vendor_complete"
                  ? "bg-butter text-butter-d"
                  : "bg-gold-50 text-butter-d"
              }`}
            >
              {item.status === "vendor_complete"
                ? "Awaiting customer confirmation"
                : item.status.replace("_", " ")}
            </span>
          </div>
          <p className="mt-1 text-[13.5px] text-ink-2">
            Customer: <span className="font-medium text-ink">{item.customerName}</span>
          </p>
          <p className="mt-0.5 text-[12.5px] text-mut">
            {formatUtc(item.scheduledAtIso)} UTC · {item.durationMinutes} mins ·{" "}
            {pence(item.grossMinor)}
          </p>
          {item.status === "vendor_complete" && (
            <p className="mt-1.5 text-[12.5px] font-medium text-butter-d">
              Payout of {pence(item.vendorShareMinor)} releases
              {item.autoReleaseAtIso
                ? ` automatically ${formatDeadline(item.autoReleaseAtIso)} UTC unless the customer confirms earlier`
                : " as soon as the customer confirms"}
              .
            </p>
          )}
          {item.notes && <p className="mt-2 text-[13px] text-ink-2">Notes: {item.notes}</p>}

      {item.outstandingRescheduleProposal && (
        <div className="mt-3 rounded-md border border-gold-300 bg-gold-50 p-3 text-[13px] text-ink-2">
          <p className="font-semibold text-ink">
            Reschedule proposed: {formatUtc(item.outstandingRescheduleProposal)} UTC
          </p>
          {item.proposalFromCustomer ? (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                void run({
                  action: "reschedule_confirm",
                  newScheduledAt: item.outstandingRescheduleProposal!,
                })
              }
              className="mt-2 rounded-full bg-leaf-800 px-3.5 py-1.5 text-[12.5px] font-semibold text-cream hover:bg-leaf-700 disabled:opacity-50"
            >
              Confirm new time
            </button>
          ) : (
            <p className="mt-0.5 text-[12px] text-mut">Waiting for customer confirmation.</p>
          )}
        </div>
      )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {item.status === "requested" && (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={() => void run({ action: "vendor_accept" })}
                className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold disabled:opacity-50"
              >
                Accept
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => setDeclineOpen((v) => !v)}
                className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-blush-d"
              >
                Decline
              </button>
            </>
          )}

          {item.status === "confirmed" && (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={() => void run({ action: "start_service" })}
                className="rounded-full bg-leaf-800 px-4 py-2 text-[13px] font-semibold text-cream disabled:opacity-50"
              >
                Start service
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => void run({ action: "vendor_cancel" })}
                className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-blush-d disabled:opacity-50"
              >
                Cancel
              </button>
            </>
          )}

          {item.status === "in_progress" && (
            <button
              type="button"
              disabled={pending}
              onClick={() => void run({ action: "mark_complete" })}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold disabled:opacity-50"
            >
              Mark complete
            </button>
          )}
        </div>
      </div>

      {declineOpen && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for declining (optional)…"
            className="min-w-48 flex-1 rounded-sm border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink outline-none focus:border-gold-500"
          />
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              void run({
                action: "vendor_decline",
                reason: reason.trim() || undefined,
              })
            }
            className="rounded-full bg-blush-d px-4 py-2 text-[13px] font-semibold text-cream disabled:opacity-50"
          >
            Confirm decline
          </button>
        </div>
      )}

      {error && <p className="mt-2 text-[12.5px] text-blush-d">{error}</p>}
    </div>
  );
}

export function VendorRequestsClient({ items }: { items: ReadonlyArray<VendorRequestItem> }) {
  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line-2 bg-surface px-8 py-14 text-center shadow-soft">
        <p className="font-serif text-[17px] font-semibold text-ink">No booking requests yet</p>
        <p className="mt-1.5 text-[13.5px] text-mut">
          New customer requests and confirmed bookings will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <RequestRow key={item.id} item={item} />
      ))}
    </div>
  );
}
