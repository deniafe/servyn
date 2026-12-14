"use client";

const PAYMENT_STATE_MAP: Record<string, { label: string; className: string }> = {
  requires_payment: {
    label: "Awaiting payment",
    className: "bg-sky text-sky-d",
  },
  processing: {
    label: "Payment processing",
    className: "bg-sky text-sky-d",
  },
  held: {
    label: "Payment held",
    className: "border border-gold-300 bg-gold-50 text-gold-600",
  },
  releasable: {
    label: "Releasing soon",
    className: "bg-leaf-50 text-leaf-700",
  },
  released: {
    label: "Payment released",
    className: "bg-mint text-mint-d",
  },
  refund_pending: {
    label: "Refund initiated",
    className: "bg-peach text-peach-d",
  },
  refunded: {
    label: "Refunded",
    className: "bg-line text-mut",
  },
  error: {
    label: "Payment error",
    className: "bg-blush text-blush-d",
  },
};

export function PaymentStatePill({ state }: { state: string }) {
  const cfg = PAYMENT_STATE_MAP[state] ?? { label: state, className: "bg-line text-mut" };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}
