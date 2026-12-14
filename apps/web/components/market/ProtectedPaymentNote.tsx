import { ShieldCheck } from "lucide-react";

/**
 * Window-free protected-payment explainer for product surfaces (U24).
 * The order release-on-fulfilment window is U28 policy work, so this copy states
 * holding and release-on-delivered-confirmation without naming a window.
 */
export function ProtectedPaymentNote() {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 p-3 text-xs leading-relaxed text-mut">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-leaf-700" aria-hidden="true" />
      <span>
        <strong className="text-ink">Protected payment:</strong> your payment is
        held by Stripe and released to the seller once your order is confirmed as
        delivered.
      </span>
    </div>
  );
}
