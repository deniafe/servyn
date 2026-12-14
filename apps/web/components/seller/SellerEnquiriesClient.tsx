"use client";
import * as React from "react";
import { MessageSquare } from "lucide-react";
import { maskCustomerFirstName, type BulkEnquiryDto } from "@servyn/shared";
import { formatPence } from "@/lib/format-pence";
import { SendQuoteDialog } from "@/components/seller/SendQuoteDialog";
import { DeclineEnquiryDialog } from "@/components/seller/DeclineEnquiryDialog";

interface Props {
  enquiries: BulkEnquiryDto[];
}

const TABS: Array<{ id: BulkEnquiryDto["state"]; label: string }> = [
  { id: "enquired", label: "New" },
  { id: "quoted", label: "Quoted" },
  { id: "converted", label: "Converted" },
  { id: "declined", label: "Declined" },
];

const STATE_PILL: Record<
  BulkEnquiryDto["state"],
  { label: string; className: string }
> = {
  enquired: { label: "New", className: "bg-gold-100 text-butter-d" },
  quoted: { label: "Quoted", className: "bg-leaf-100 text-leaf-800" },
  converted: { label: "Converted", className: "bg-surface-2 text-ink-2" },
  declined: { label: "Declined", className: "bg-blush text-danger" },
};

export function SellerEnquiriesClient({ enquiries: initial }: Props) {
  const [data, setData] = React.useState<BulkEnquiryDto[]>(initial);
  const [activeTab, setActiveTab] = React.useState<BulkEnquiryDto["state"]>("enquired");
  const [quoteTarget, setQuoteTarget] = React.useState<BulkEnquiryDto | null>(null);
  const [declineTarget, setDeclineTarget] = React.useState<BulkEnquiryDto | null>(null);
  const [declineOpen, setDeclineOpen] = React.useState(false);

  const filtered = data.filter((e) => e.state === activeTab);

  function handleSent(updated: BulkEnquiryDto) {
    setData((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
  }

  function handleDeclined(updated: BulkEnquiryDto) {
    setData((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
  }

  return (
    <>
      {/* Tab bar */}
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1 shadow-soft">
        {TABS.map((tab) => {
          const count = data.filter((e) => e.state === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                activeTab === tab.id
                  ? "bg-leaf-900 text-cream"
                  : "text-ink-2 hover:bg-surface-2 hover:text-ink"
              }`}
            >
              {tab.label}
              {count > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    activeTab === tab.id ? "bg-cream/15 text-cream" : "bg-surface-2 text-mut"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-surface py-16 text-center">
          <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-surface-2 text-mut">
            <MessageSquare className="size-5" aria-hidden="true" />
          </span>
          <p className="text-[14px] font-semibold text-ink">No enquiries here</p>
          <p className="mt-1 text-[13px] text-mut">
            Bulk enquiries from customers will appear when submitted.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {filtered.map((enq) => {
            const pill = STATE_PILL[enq.state];
            return (
              <li
                key={enq.id}
                className="rounded-lg border border-line bg-surface p-4 shadow-soft hover:border-line-2 hover:shadow-lift transition-shadow"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[14px] font-semibold text-ink">
                        {enq.productTitle}
                      </p>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pill.className}`}
                      >
                        {pill.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-mut">
                      From {maskCustomerFirstName(enq.customerDisplayName)} · Qty: {enq.request.quantity}
                      {enq.quoteTotalMinor !== null && enq.quoteTotalMinor !== undefined && (
                        <> · Quote: <span className="font-semibold text-ink">{formatPence(enq.quoteTotalMinor)}</span></>
                      )}
                    </p>
                    <p className="mt-0.5 text-[12px] text-mut">
                      {new Date(enq.createdAt).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                    {enq.request.notes && (
                      <p className="mt-1 text-[12.5px] italic text-mut">
                        &ldquo;{enq.request.notes}&rdquo;
                      </p>
                    )}
                  </div>

                  {enq.state === "enquired" && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setQuoteTarget(enq)}
                        className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[12.5px] font-bold text-gold-ink shadow-gold"
                      >
                        Send quote
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeclineTarget(enq);
                          setDeclineOpen(true);
                        }}
                        className="rounded-full border border-line-2 px-4 py-2 text-[12.5px] font-semibold text-mut hover:border-danger hover:text-danger"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Send quote slide-over */}
      <SendQuoteDialog
        key={quoteTarget?.id ?? "closed"}
        enquiry={quoteTarget}
        onClose={() => setQuoteTarget(null)}
        onSent={handleSent}
      />

      {/* Decline dialog */}
      {declineTarget && (
        <DeclineEnquiryDialog
          open={declineOpen}
          onOpenChange={(v) => {
            setDeclineOpen(v);
            if (!v) setDeclineTarget(null);
          }}
          enquiry={declineTarget}
          onDeclined={handleDeclined}
        />
      )}
    </>
  );
}
