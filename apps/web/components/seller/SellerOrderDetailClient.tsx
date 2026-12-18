"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Package, MapPin, Truck, AlertCircle, Pencil } from "lucide-react";
import {
  OrderActionResponseSchema,
  UpdateOrderTrackingResponseSchema,
  type OrderDto,
} from "@servyn/shared";
import { formatPence } from "@/lib/format-pence";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MarkShippedDialog } from "./MarkShippedDialog";
import { MarkDeliveredDialog } from "./MarkDeliveredDialog";
import { SellerCancelOrderDialog } from "./SellerCancelOrderDialog";
import { AcceptReturnDialog } from "./AcceptReturnDialog";
import { DeclineReturnDialog } from "./DeclineReturnDialog";
import { OrderChatPanel } from "@/components/orders/OrderChatPanel";
import { OrderStatusTimeline } from "@/components/orders/OrderStatusTimeline";
import { PaymentStatePill } from "@/components/orders/PaymentStatePill";

const CARRIERS = [
  "Royal Mail",
  "Evri",
  "DPD",
  "DHL",
  "UPS",
  "FedEx",
  "Other",
] as const;

interface Props {
  order: OrderDto;
  currentUserId: string;
  customerDisplayName: string;
  // U28: payment FSM state pill
  paymentState?: string | null;
}

export function SellerOrderDetailClient({ order, currentUserId, customerDisplayName, paymentState }: Props) {
  const router = useRouter();
  const [localOrder, setLocalOrder] = React.useState(order);
  const [localPaymentState, setLocalPaymentState] = React.useState<string | null>(
    paymentState ?? null,
  );
  const [shipOpen, setShipOpen] = React.useState(false);
  const [deliverOpen, setDeliverOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [acceptReturnOpen, setAcceptReturnOpen] = React.useState(false);
  const [declineReturnOpen, setDeclineReturnOpen] = React.useState(false);
  const [processOpen, setProcessOpen] = React.useState(false);
  const [processing, setProcessing] = React.useState(false);
  const [processError, setProcessError] = React.useState<string | null>(null);
  const [editingTracking, setEditingTracking] = React.useState(false);
  const [editCarrier, setEditCarrier] = React.useState(order.trackingCarrier ?? CARRIERS[0]);
  const [editTrackingNumber, setEditTrackingNumber] = React.useState(order.trackingNumber ?? "");
  const [savingTracking, setSavingTracking] = React.useState(false);
  const [trackingError, setTrackingError] = React.useState<string | null>(null);

  const shortRef = localOrder.id.slice(0, 8).toUpperCase();
  const canProcess = localOrder.status === "confirmed";
  const canShip = ["confirmed", "processing"].includes(localOrder.status);
  const canCancel = !["shipped", "delivered", "cancelled", "refunded"].includes(localOrder.status);
  const canDeliver = localOrder.status === "shipped";
  const canEditTracking = localOrder.status === "shipped" || localOrder.status === "delivered";
  const hasReturnPending = !!localOrder.returnRequestedAt && localOrder.status !== "refunded";

  async function handleProcess() {
    setProcessing(true);
    setProcessError(null);
    try {
      const res = await fetch(`/api/v1/seller/orders/${localOrder.id}/process`, { method: "POST" });
      const raw: unknown = await res.json();
      const parsed = OrderActionResponseSchema.safeParse(raw);
      if (!parsed.success || !parsed.data.ok) {
        const msg =
          parsed.success && !parsed.data.ok ? parsed.data.error.message : "Failed to update order.";
        setProcessError(msg);
        return;
      }
      setLocalOrder((prev) => ({ ...prev, status: "processing" }));
      setProcessOpen(false);
    } catch {
      setProcessError("Could not update order status. Please try again.");
    } finally {
      setProcessing(false);
    }
  }

  async function handleSaveTracking(e: React.FormEvent) {
    e.preventDefault();
    if (!editTrackingNumber.trim()) {
      setTrackingError("Tracking number is required.");
      return;
    }
    setSavingTracking(true);
    setTrackingError(null);
    try {
      const res = await fetch(`/api/v1/seller/orders/${localOrder.id}/tracking`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carrier: editCarrier,
          trackingNumber: editTrackingNumber.trim(),
        }),
      });
      const raw: unknown = await res.json();
      const parsed = UpdateOrderTrackingResponseSchema.safeParse(raw);
      if (!parsed.success || !parsed.data.ok) {
        const msg =
          parsed.success && !parsed.data.ok
            ? parsed.data.error.message
            : "Could not update tracking details.";
        setTrackingError(msg);
        return;
      }
      setLocalOrder((prev) => ({
        ...prev,
        trackingCarrier: parsed.data.ok ? parsed.data.data.trackingCarrier : prev.trackingCarrier,
        trackingNumber: parsed.data.ok ? parsed.data.data.trackingNumber : prev.trackingNumber,
      }));
      setEditingTracking(false);
    } catch {
      setTrackingError("Could not update tracking details. Please try again.");
    } finally {
      setSavingTracking(false);
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-serif text-[clamp(1.3rem,3vw,1.8rem)] font-semibold text-ink">
          Order #{shortRef}
        </h1>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <p className="text-[13px] text-mut" suppressHydrationWarning>
            Customer: <span className="font-semibold text-ink">{customerDisplayName}</span> ·{" "}
            {new Date(localOrder.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" })}
          </p>
          {localPaymentState && <PaymentStatePill state={localPaymentState} />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left column */}
        <div className="flex flex-col gap-5">
          {/* Items */}
          <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
            <h2 className="mb-3 text-[13px] font-bold uppercase tracking-[0.1em] text-mut">Items</h2>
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

          {/* Delivery address (full — seller needs it for fulfilment) */}
          <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
            <div className="mb-2 flex items-center gap-2">
              <MapPin className="size-4 text-leaf-700" aria-hidden="true" />
              <h2 className="text-[13px] font-bold uppercase tracking-[0.1em] text-mut">Ship to</h2>
            </div>
            <p className="text-[13.5px] font-semibold text-ink">{localOrder.delivery.fullName}</p>
            <p className="text-[13px] text-ink-2">{localOrder.delivery.addressLine1}</p>
            {localOrder.delivery.addressLine2 && (
              <p className="text-[13px] text-ink-2">{localOrder.delivery.addressLine2}</p>
            )}
            <p className="text-[13px] text-ink-2">
              {localOrder.delivery.city}, {localOrder.delivery.postcode}
            </p>
            {localOrder.delivery.phone && (
              <p className="mt-1 text-[12.5px] text-mut">{localOrder.delivery.phone}</p>
            )}
          </div>

          {/* Tracking info (editable inline once shipped) */}
          {localOrder.trackingCarrier && (
            <div className="rounded-md border border-line bg-surface-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Truck className="size-4 text-leaf-700" aria-hidden="true" />
                  <span className="text-[13px] font-semibold text-ink">Tracking info</span>
                </div>
                {canEditTracking && !editingTracking && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditCarrier(localOrder.trackingCarrier ?? CARRIERS[0]);
                      setEditTrackingNumber(localOrder.trackingNumber ?? "");
                      setTrackingError(null);
                      setEditingTracking(true);
                    }}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-leaf-700 hover:text-leaf-900"
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                    Edit
                  </button>
                )}
              </div>
              {editingTracking ? (
                <form onSubmit={handleSaveTracking} className="mt-2.5 flex flex-col gap-2.5">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      aria-label="Carrier"
                      value={editCarrier}
                      onChange={(e) => setEditCarrier(e.target.value)}
                      className="rounded-md border border-line-2 bg-surface px-2.5 py-1.5 text-[13px] text-ink focus:border-gold-500 focus:outline-none"
                    >
                      {CARRIERS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="Tracking number"
                      type="text"
                      value={editTrackingNumber}
                      onChange={(e) => setEditTrackingNumber(e.target.value)}
                      maxLength={100}
                      required
                      className="rounded-md border border-line-2 bg-surface px-2.5 py-1.5 text-[13px] text-ink focus:border-gold-500 focus:outline-none"
                    />
                  </div>
                  {trackingError && <p className="text-[12px] text-blush-d">{trackingError}</p>}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={savingTracking}
                      className="rounded-full bg-leaf-800 px-3.5 py-1 text-[12px] font-semibold text-cream hover:bg-leaf-700 disabled:opacity-50"
                    >
                      {savingTracking ? "Saving…" : "Save"}
                    </button>
                    <button
                      type="button"
                      disabled={savingTracking}
                      onClick={() => setEditingTracking(false)}
                      className="rounded-full border border-line-2 bg-surface px-3.5 py-1 text-[12px] font-semibold text-ink-2"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="mt-1 text-[13px] text-ink-2">
                    <span className="text-mut">Carrier:</span> {localOrder.trackingCarrier}
                  </p>
                  <p className="text-[13px] text-ink-2">
                    <span className="text-mut">Tracking number:</span> {localOrder.trackingNumber}
                  </p>
                </>
              )}
            </div>
          )}

          {/* Return request section */}
          {hasReturnPending && (
            <div className="rounded-lg border border-gold-300 bg-gold-50 p-5">
              <div className="mb-2 flex items-center gap-2">
                <AlertCircle className="size-4.5 text-gold-600" aria-hidden="true" />
                <span className="text-[13.5px] font-semibold text-leaf-800">Return requested</span>
              </div>
              <p className="mb-1 text-[12.5px] text-mut">Customer&apos;s reason:</p>
              <p className="mb-4 text-[13px] text-ink-2">{localOrder.returnReason}</p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setAcceptReturnOpen(true)}
                  className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-bold text-gold-ink shadow-gold"
                >
                  Accept return
                </button>
                <button
                  type="button"
                  onClick={() => setDeclineReturnOpen(true)}
                  className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-semibold text-ink-2"
                >
                  Decline return
                </button>
              </div>
            </div>
          )}

          {/* Action bar */}
          <div className="flex flex-wrap gap-3">
            {canProcess && (
              <button
                type="button"
                onClick={() => {
                  setProcessError(null);
                  setProcessOpen(true);
                }}
                disabled={processing}
                className="rounded-full border border-leaf-200 bg-leaf-50 px-5 py-2.5 text-[13.5px] font-semibold text-leaf-700 hover:bg-leaf-100 disabled:opacity-50"
              >
                Start processing
              </button>
            )}
            {canShip && (
              <button
                type="button"
                onClick={() => setShipOpen(true)}
                className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-bold text-gold-ink shadow-gold"
              >
                Mark as shipped
              </button>
            )}
            {canDeliver && (
              <button
                type="button"
                onClick={() => setDeliverOpen(true)}
                className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2"
              >
                Mark as delivered
              </button>
            )}
            {canCancel && (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="rounded-full border border-blush-d bg-surface px-5 py-2.5 text-[13.5px] font-semibold text-blush-d"
              >
                Cancel & refund
              </button>
            )}
          </div>
          {processError && <p className="text-[13px] text-blush-d">{processError}</p>}
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-5">
          <OrderStatusTimeline order={localOrder} />
          <OrderChatPanel orderId={localOrder.id} currentUserId={currentUserId} enableAiReplies />
        </div>
      </div>

      {/* Dialogs */}
      <Dialog
        open={processOpen}
        onOpenChange={(v) => {
          if (!v) setProcessOpen(false);
        }}
      >
        <DialogContent className="w-[min(420px,94vw)] rounded-lg border border-line bg-surface p-6 shadow-modal">
          <DialogHeader>
            <DialogTitle className="font-serif text-[1.1rem] font-semibold text-ink">
              Move to processing?
            </DialogTitle>
            <DialogDescription className="mt-1 text-[13px] text-mut">
              Confirm that you are preparing this order for dispatch.
            </DialogDescription>
          </DialogHeader>
          {processError && <p className="mt-2 text-[13px] text-blush-d">{processError}</p>}
          <DialogFooter className="mt-5 flex gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setProcessOpen(false)}
              disabled={processing}
              className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleProcess}
              disabled={processing}
              className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700"
            >
              {processing ? "Updating…" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <MarkShippedDialog
        orderId={localOrder.id}
        open={shipOpen}
        onClose={() => setShipOpen(false)}
        onSuccess={(carrier, trackingNumber) =>
          setLocalOrder((prev) => ({ ...prev, status: "shipped", trackingCarrier: carrier, trackingNumber }))
        }
      />
      <MarkDeliveredDialog
        orderId={localOrder.id}
        open={deliverOpen}
        onClose={() => setDeliverOpen(false)}
        onSuccess={() => {
          setLocalOrder((prev) => ({ ...prev, status: "delivered" }));
          setLocalPaymentState((prev) => (prev === "held" ? "releasable" : prev));
        }}
      />
      <SellerCancelOrderDialog
        orderId={localOrder.id}
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onSuccess={(result) => {
          const nextStatus = result?.status ?? "refunded";
          setLocalOrder((prev) => ({ ...prev, status: nextStatus }));
          setLocalPaymentState((prev) =>
            result?.paymentState === "refunded" || result?.paymentState === "error"
              ? result.paymentState
              : prev
                ? "refunded"
                : prev,
          );
          router.refresh();
        }}
      />
      <AcceptReturnDialog
        orderId={localOrder.id}
        returnReason={localOrder.returnReason ?? null}
        open={acceptReturnOpen}
        onClose={() => setAcceptReturnOpen(false)}
        onSuccess={() => {
          setLocalOrder((prev) => ({ ...prev, status: "refunded" }));
          setLocalPaymentState((prev) => (prev ? "refunded" : prev));
          router.refresh();
        }}
      />
      <DeclineReturnDialog
        orderId={localOrder.id}
        open={declineReturnOpen}
        onClose={() => setDeclineReturnOpen(false)}
        onSuccess={() =>
          setLocalOrder((prev) => ({ ...prev, returnRequestedAt: null, returnReason: null }))
        }
      />
    </div>
  );
}
