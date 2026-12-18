"use client";
import * as React from "react";
import Link from "next/link";
import { Package, MapPin, Truck, Star } from "lucide-react";
import type { OrderDto } from "@servyn/shared";
import { formatPence } from "@/lib/format-pence";
import { CancelOrderDialog } from "./CancelOrderDialog";
import { RequestReturnDialog } from "./RequestReturnDialog";
import { ReportOrderDialog } from "./ReportOrderDialog";
import { OrderChatPanel } from "./OrderChatPanel";
import { OrderStatusTimeline } from "./OrderStatusTimeline";
import { PaymentStatePill } from "./PaymentStatePill";

interface Props {
  order: OrderDto;
  currentUserId: string;
  hasReview?: boolean;
  existingReview?: { rating: number; body: string | null } | null;
  // U28: payment FSM state pill
  paymentState?: string | null;
}

export function OrderDetailClient({
  order,
  currentUserId,
  hasReview = false,
  existingReview = null,
  paymentState,
}: Props) {
  const [localOrder, setLocalOrder] = React.useState(order);
  const [localPaymentState, setLocalPaymentState] = React.useState<string | null>(
    paymentState ?? null,
  );
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [returnOpen, setReturnOpen] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);

  const shortRef = localOrder.id.slice(0, 8).toUpperCase();
  const canCancel = ["confirmed", "processing"].includes(localOrder.status);
  const canReturn = localOrder.status === "delivered" && !localOrder.returnRequestedAt;
  const hasReturn = !!localOrder.returnRequestedAt;

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-serif text-[clamp(1.3rem,3vw,1.8rem)] font-semibold text-ink">
          Order #{shortRef}
        </h1>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <p className="text-[13px] text-mut" suppressHydrationWarning>
            Placed{" "}
            {new Date(localOrder.createdAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "Europe/London",
            })}
          </p>
          {localPaymentState && <PaymentStatePill state={localPaymentState} />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left column */}
        <div className="flex flex-col gap-5">
          {/* Items */}
          <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
            <h2 className="mb-3 text-[13px] font-bold uppercase tracking-[0.1em] text-mut">
              Items ordered
            </h2>
            <ul className="divide-y divide-line">
              {localOrder.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-3">
                  <div className="size-10 shrink-0 overflow-hidden rounded-md border border-line bg-surface-2">
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.image} alt={item.title} className="size-full object-cover" />
                    ) : (
                      <div className="flex size-full items-center justify-center">
                        <Package className="size-5 text-mut" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-ink">{item.title}</p>
                    <p className="text-[12px] text-mut">Qty: {item.qty}</p>
                  </div>
                  <span className="shrink-0 font-serif text-[14px] font-bold tabular-nums text-ink">
                    {formatPence(item.unitPriceMinor * item.qty)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
              <span className="text-[13px] text-mut">Total</span>
              <span className="font-serif text-[18px] font-bold tabular-nums text-ink">
                {formatPence(localOrder.totalMinor)}
              </span>
            </div>
          </div>

          {/* Delivery address */}
          <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
            <div className="mb-2 flex items-center gap-2">
              <MapPin className="size-4 text-leaf-700" aria-hidden="true" />
              <h2 className="text-[13px] font-bold uppercase tracking-[0.1em] text-mut">
                Delivery address
              </h2>
            </div>
            <p className="text-[13.5px] text-ink">{localOrder.delivery.fullName}</p>
            <p className="text-[13px] text-ink-2">{localOrder.delivery.addressLine1}</p>
            {localOrder.delivery.addressLine2 && (
              <p className="text-[13px] text-ink-2">{localOrder.delivery.addressLine2}</p>
            )}
            <p className="text-[13px] text-ink-2">
              {localOrder.delivery.city}, {localOrder.delivery.postcode}
            </p>
          </div>

          {/* Tracking info (shown when shipped or later) */}
          {["shipped", "delivered", "completed", "refunded"].includes(localOrder.status) &&
            localOrder.trackingCarrier && (
              <div className="rounded-md border border-line p-3 bg-surface-2">
                <div className="flex items-center gap-2">
                  <Truck className="size-4 text-leaf-700" aria-hidden="true" />
                  <span className="text-[13px] font-semibold text-ink">Tracking info</span>
                </div>
                <p className="mt-1 text-[13px] text-ink-2">
                  <span className="text-mut">Carrier:</span> {localOrder.trackingCarrier}
                </p>
                <p className="text-[13px] text-ink-2">
                  <span className="text-mut">Tracking number:</span> {localOrder.trackingNumber}
                </p>
              </div>
            )}

          {/* Return request banner */}
          {hasReturn && (
            <div className="rounded-md border border-gold-300 bg-gold-50 p-4">
              <p className="text-[13px] font-semibold text-leaf-800">Return requested</p>
              <p className="mt-0.5 text-[12.5px] text-ink-2">{localOrder.returnReason}</p>
              <p className="mt-1 text-[11.5px] text-mut" suppressHydrationWarning>
                {localOrder.returnRequestedAt
                  ? `Requested ${new Date(localOrder.returnRequestedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" })}`
                  : ""}
              </p>
            </div>
          )}

          {/* Action bar */}
          <div className="flex flex-wrap gap-3">
            {canCancel && (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2 hover:border-blush-d hover:text-blush-d"
              >
                Cancel order
              </button>
            )}
            {canReturn && (
              <button
                type="button"
                onClick={() => setReturnOpen(true)}
                className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2 hover:border-gold-500 hover:text-leaf-800"
              >
                Request return
              </button>
            )}
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-semibold text-mut hover:text-ink-2"
            >
              Report a problem
            </button>
          </div>

          {/* Review CTA / settled state — only for delivered orders */}
          {localOrder.status === "delivered" && (
            hasReview || existingReview ? (
              <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Star className="size-4 fill-gold-500 text-gold-500" aria-hidden="true" />
                    <p className="text-[13.5px] font-semibold text-ink">You reviewed this order</p>
                  </div>
                  {existingReview && (
                    <div className="flex items-center gap-1" aria-label={`Rated ${existingReview.rating} out of 5`}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`size-3.5 ${
                            star <= existingReview.rating
                              ? "fill-gold-500 text-gold-500"
                              : "fill-none text-line"
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                      <span className="ml-1 text-[12px] font-semibold text-ink tabular-nums">
                        {existingReview.rating}/5
                      </span>
                    </div>
                  )}
                </div>
                {existingReview?.body ? (
                  <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-ink-2">
                    &ldquo;{existingReview.body}&rdquo;
                  </p>
                ) : (
                  <p className="mt-1 text-[12.5px] text-mut">
                    Thank you — your review helps others in the community.
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
                <div className="flex items-center gap-2">
                  <Star className="size-4 text-gold-500" aria-hidden="true" />
                  <p className="text-[13.5px] font-semibold text-ink">How was your order?</p>
                </div>
                <p className="mt-1 text-[12.5px] text-ink-2">
                  Share your experience — it takes about a minute and helps others find great sellers.
                </p>
                <Link
                  href={`/orders/${localOrder.id}/review`}
                  className="mt-3 inline-block rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
                >
                  Leave a review
                </Link>
              </div>
            )
          )}
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-5">
          <OrderStatusTimeline order={localOrder} showCancelledDetail />
          <OrderChatPanel orderId={localOrder.id} currentUserId={currentUserId} />
        </div>
      </div>

      {/* Dialogs */}
      <CancelOrderDialog
        orderId={localOrder.id}
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onSuccess={() => {
          setLocalOrder((prev) => ({ ...prev, status: "refunded" }));
          setLocalPaymentState((prev) => (prev ? "refunded" : prev));
        }}
      />
      <RequestReturnDialog
        orderId={localOrder.id}
        open={returnOpen}
        onClose={() => setReturnOpen(false)}
        onSuccess={() =>
          setLocalOrder((prev) => ({
            ...prev,
            returnRequestedAt: new Date().toISOString(),
          }))
        }
      />
      <ReportOrderDialog
        orderId={localOrder.id}
        open={reportOpen}
        onClose={() => setReportOpen(false)}
      />
    </div>
  );
}
