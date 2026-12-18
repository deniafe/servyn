"use client";
import type { OrderDto } from "@servyn/shared";

const STATUS_STEPS = ["placed", "confirmed", "processing", "shipped", "delivered"] as const;

interface Props {
  order: OrderDto;
  showCancelledDetail?: boolean;
}

export function OrderStatusTimeline({ order, showCancelledDetail = false }: Props) {
  const history = order.statusHistory ?? [];

  function getTimestampFor(step: string): string | null {
    if (step === "placed") return order.createdAt;
    const entry = history.find((h) => h.status === step);
    return entry?.at ?? null;
  }

  const currentStepIndex = (() => {
    const s = order.status;
    if (s === "refunded" || s === "cancelled") return -1;
    if (s === "completed") return STATUS_STEPS.length - 1;
    return STATUS_STEPS.findIndex((step) => step === s);
  })();

  return (
    <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
      <h3 className="mb-4 text-[13px] font-bold uppercase tracking-[0.1em] text-mut">
        Order status
      </h3>
      {order.status === "cancelled" || order.status === "refunded" ? (
        <div className="rounded-md border border-line bg-surface-2 px-4 py-3 text-[13.5px]">
          <span className="font-semibold text-ink">
            {order.status === "refunded" ? "Order refunded" : "Order cancelled"}
          </span>
          {showCancelledDetail && (
            <p className="mt-0.5 text-mut">
              {order.status === "refunded"
                ? "A full refund has been initiated and may take 5–10 business days to appear."
                : "This order was cancelled. If you paid, a full refund has been initiated."}
            </p>
          )}
        </div>
      ) : (
        <ol className="relative space-y-4 pl-6">
          {STATUS_STEPS.map((step, idx) => {
            const isPast = idx < currentStepIndex;
            const isCurrent = idx === currentStepIndex;
            const ts = getTimestampFor(step);
            return (
              <li key={step} className="relative flex items-start gap-3">
                {idx < STATUS_STEPS.length - 1 && (
                  <span
                    className={`absolute left-[-18px] top-5 h-full w-0.5 ${
                      isPast || isCurrent ? "bg-leaf-300" : "bg-line"
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`absolute left-[-24px] flex size-6 items-center justify-center rounded-full text-[11px] font-bold ${
                    isCurrent
                      ? "bg-leaf-900 text-cream"
                      : isPast
                      ? "bg-leaf-100 text-leaf-700"
                      : "bg-line text-mut"
                  }`}
                  aria-hidden="true"
                >
                  {isPast ? "✓" : idx + 1}
                </span>
                <div>
                  <p
                    className={`text-[13.5px] font-semibold capitalize ${
                      isCurrent ? "text-ink" : isPast ? "text-ink-2" : "text-mut"
                    }`}
                  >
                    {step === "placed" ? "Order placed" : step.charAt(0).toUpperCase() + step.slice(1)}
                  </p>
                  {ts && (
                    <p className="text-[11.5px] text-mut" suppressHydrationWarning>
                      {new Date(ts).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        timeZone: "Europe/London",
                      })}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
