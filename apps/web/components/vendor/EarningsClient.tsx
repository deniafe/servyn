"use client";

import React from "react";
import Link from "next/link";
import { CreditCard, ExternalLink } from "lucide-react";
import type { TransactionItemDto } from "@servyn/shared";
import { TransactionDetailSheet } from "./TransactionDetailSheet";
import { WhenDoIGetPaidPopover } from "./WhenDoIGetPaidPopover";

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const STATE_PILL: Record<
  string,
  { label: string; className: string }
> = {
  held: { label: "Awaiting confirmation", className: "bg-butter text-butter-d" },
  releasable: { label: "Processing payout", className: "bg-gold-100 text-butter-d" },
  released: { label: "Paid out", className: "bg-mint text-mint-d" },
  refunded: { label: "Refunded", className: "bg-blush text-blush-d" },
  disputed: { label: "Under review", className: "bg-sky text-sky-d" },
  under_review: { label: "Under review", className: "bg-sky text-sky-d" },
  processing: { label: "Processing", className: "bg-surface-2 text-ink-2" },
  requires_payment: { label: "Awaiting payment", className: "bg-surface-2 text-ink-2" },
  refund_pending: { label: "Refund processing", className: "bg-butter text-butter-d" },
  error: { label: "Error", className: "bg-blush text-blush-d" },
};

interface Props {
  initialTransactions: TransactionItemDto[];
  initialNextCursor: string | null;
  hasStripeAccount: boolean;
}

export function EarningsClient({
  initialTransactions,
  initialNextCursor,
  hasStripeAccount,
}: Props) {
  const [transactions, setTransactions] =
    React.useState<TransactionItemDto[]>(initialTransactions);
  const [nextCursor, setNextCursor] = React.useState<string | null>(initialNextCursor);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [selectedTx, setSelectedTx] = React.useState<TransactionItemDto | null>(null);

  async function loadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/v1/vendor/earnings?cursor=${encodeURIComponent(nextCursor)}`);
      if (!res.ok) {
        setLoadError("Could not load more transactions. Please try again.");
        return;
      }
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          transactions: TransactionItemDto[];
          nextCursor: string | null;
        };
      };
      if (json.ok && json.data) {
        setTransactions((prev) => [...prev, ...json.data!.transactions]);
        setNextCursor(json.data.nextCursor);
      } else {
        setLoadError("Could not load more transactions. Please try again.");
      }
    } catch {
      setLoadError("Network error while loading transactions.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Actions strip */}
      <div className="flex flex-wrap items-center gap-3">
        <WhenDoIGetPaidPopover />
        {hasStripeAccount ? (
          <a
            href="https://connect.stripe.com/express_login"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[13px] font-medium text-ink-2 hover:border-leaf-500 hover:bg-leaf-50"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            View Stripe dashboard
          </a>
        ) : (
          <Link
            href="/vendor/connect"
            className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-1.5 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-105"
          >
            <CreditCard className="size-4" aria-hidden="true" />
            Connect Stripe for payouts
          </Link>
        )}
      </div>

      {/* Transaction list */}
      <div className="rounded-lg border border-line bg-surface shadow-soft">
        <div className="border-b border-line px-5 py-3.5">
          <h2 className="font-serif text-[1.05rem] font-semibold text-ink">Transactions</h2>
        </div>

        {transactions.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-[13.5px] text-mut">
              No transactions yet. Once customers pay for bookings, they will appear here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {transactions.map((tx) => {
              const pill = STATE_PILL[tx.state] ?? {
                label: tx.state,
                className: "bg-surface-2 text-ink-2",
              };
              return (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-surface-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium text-ink">
                      {tx.serviceTitle ?? "Booking payment"}
                    </p>
                    <p className="mt-0.5 text-[12px] text-mut">
                      {tx.bookingId ? `Ref ${tx.bookingId.slice(-8).toUpperCase()}` : "—"}
                      {tx.heldAt ? ` · ${formatDate(tx.heldAt)}` : ""}
                      {tx.autoReleaseAt
                        ? ` · releases ${formatDate(tx.autoReleaseAt)}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${pill.className}`}
                    >
                      {pill.label}
                    </span>
                    <span className="font-serif text-[1rem] font-semibold text-leaf-800">
                      {pence(tx.vendorShareMinor)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedTx(tx)}
                      className="cursor-pointer rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12px] font-medium text-ink-2 hover:border-leaf-500 hover:bg-leaf-50"
                    >
                      Details
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {loadError && (
          <div className="border-t border-line px-5 py-3 text-[13px] text-blush-d">{loadError}</div>
        )}

        {nextCursor && (
          <div className="border-t border-line px-5 py-4">
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="cursor-pointer text-[13px] font-medium text-leaf-700 hover:underline disabled:opacity-50"
            >
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          </div>
        )}
      </div>

      {selectedTx && (
        <TransactionDetailSheet
          tx={selectedTx}
          open={true}
          onClose={() => setSelectedTx(null)}
        />
      )}
    </div>
  );
}
