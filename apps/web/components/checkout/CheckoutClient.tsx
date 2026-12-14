"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { MapPin, Plus } from "lucide-react";
import { useCart } from "@/components/home/CartProvider";
import { formatPence } from "@/lib/format-pence";
import { computeDeliveryFee } from "@/lib/delivery";
import { ProtectedPaymentNote } from "@/components/market/ProtectedPaymentNote";
import { AddressBookEntryDialog } from "@/components/checkout/AddressBookEntryDialog";
import { DeliveryMethodRadio } from "@/components/checkout/DeliveryMethodRadio";
import { OutOfStockDialog } from "@/components/checkout/OutOfStockDialog";
import {
  CreateOrderResponseSchema,
  type AddressDto,
  type DeliveryMethod,
  type OrderDto,
  type StockConflictItem,
} from "@servyn/shared";
import { MarketProductIllustration } from "@/components/market/MarketProductIllustration";
import { MARKET_PRODUCTS, type MarketProductId } from "@/lib/mock-market";

function illustrationIdFor(productId: string): MarketProductId {
  return MARKET_PRODUCTS.find((p) => p.id === productId)?.id ?? "shea";
}

// Lazy-load Stripe only once
let stripePromise: ReturnType<typeof loadStripe> | null = null;
function getStripePromise() {
  if (!stripePromise) {
    const key = process.env["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"] ?? "";
    stripePromise = loadStripe(key);
  }
  return stripePromise;
}

interface CheckoutClientProps {
  initialAddresses: AddressDto[];
  initialOrder?: OrderDto | null;
}

/** Inner form — rendered inside <Elements> so it can access Stripe hooks */
function CheckoutForm({
  addresses: initialAddresses,
  initialOrder,
  onOrderCreated,
}: {
  addresses: AddressDto[];
  initialOrder?: OrderDto | null;
  onOrderCreated: (id: string) => void;
}) {
  const router = useRouter();
  const stripe = useStripe();
  const elements = useElements();
  const { items, removeItem } = useCart();
  const orderId = initialOrder?.id;

  const [addresses, setAddresses] = React.useState<AddressDto[]>(initialAddresses);
  const [selectedAddressId, setSelectedAddressId] = React.useState<string>(
    initialAddresses.find((a) => a.isDefault)?.id ?? initialAddresses[0]?.id ?? "",
  );
  const [deliveryMethod, setDeliveryMethod] = React.useState<DeliveryMethod>("standard");
  const [addAddrOpen, setAddAddrOpen] = React.useState(false);

  const [payError, setPayError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [stockConflict, setStockConflict] = React.useState<StockConflictItem[]>([]);
  const [stockDialogOpen, setStockDialogOpen] = React.useState(false);

  const displayLines = React.useMemo(
    () =>
      initialOrder
        ? initialOrder.items.map((item) => ({
            key: item.id,
            productId: item.productId,
            title: item.title,
            image: item.image ?? null,
            quantity: item.qty,
            unitPriceMinor: item.unitPriceMinor,
          }))
        : items.map((item) => ({
            key: item.key,
            productId: item.productId,
            title: item.title,
            image: item.image,
            quantity: item.quantity,
            unitPriceMinor: item.unitPriceMinor,
          })),
    [initialOrder, items],
  );

  // Totals computed for display only; server re-validates on POST /api/v1/orders
  const subtotalMinor = displayLines.reduce((s, i) => s + i.unitPriceMinor * i.quantity, 0);
  const deliveryMinor = computeDeliveryFee(subtotalMinor, deliveryMethod);
  const totalMinor = subtotalMinor + deliveryMinor;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setPayError(null);

    if (!selectedAddressId) {
      setPayError("Please add a delivery address before continuing.");
      return;
    }

    setSubmitting(true);
    try {
      // 1. Validate Stripe PaymentElement fields before creating the order
      const { error: submitError } = await elements.submit();
      if (submitError) {
        setPayError(submitError.message ?? "Please check your payment details.");
        setSubmitting(false);
        return;
      }

      // 2. Create (or update) the order server-side -> get Stripe client_secret
      const orderRes = await fetch("/api/v1/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addressId: selectedAddressId,
          deliveryMethod,
          orderId: orderId ?? undefined,
          guestItems:
            !orderId && items.length > 0
              ? items.map((i) => ({
                  productId: i.productId,
                  qty: i.quantity,
                  isBulk: i.mode === "bulk",
                }))
              : undefined,
        }),
      });

      const rawOrderData: unknown = await orderRes.json();
      const parsedOrder = CreateOrderResponseSchema.safeParse(rawOrderData);

      if (!parsedOrder.success) {
        setPayError("Unexpected server response. Please try again.");
        setSubmitting(false);
        return;
      }

      if (!parsedOrder.data.ok) {
        const err = parsedOrder.data.error;
        if (err.code === "STOCK_CONFLICT" && err.items && err.items.length > 0) {
          setStockConflict(err.items);
          setStockDialogOpen(true);
          setSubmitting(false);
          return;
        }
        setPayError(err.message ?? "Order creation failed. Please try again.");
        setSubmitting(false);
        return;
      }

      const { clientSecret, orderId: createdOrderId } = parsedOrder.data.data;

      onOrderCreated(createdOrderId);

      // 3. Confirm payment via Stripe Elements (redirects to return_url on success)
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const confirmResult = await stripe.confirmPayment({
        elements,
        clientSecret,
        confirmParams: {
          return_url: `${origin}/orders/${createdOrderId}/confirmation`,
        },
      });

      if (confirmResult.error) {
        setPayError(confirmResult.error.message ?? "Payment failed. Please check your card details.");
        setSubmitting(false);
      }
    } catch {
      setPayError("Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  function handleAddressSaved(address: AddressDto) {
    setAddresses((prev) => [address, ...prev]);
    setSelectedAddressId(address.id);
    setPayError(null);
  }

  function handleRemoveConflictAndContinue() {
    const conflictIds = new Set(stockConflict.map((c) => c.productId));
    for (const item of items) {
      if (conflictIds.has(item.productId)) {
        removeItem(item.key);
      }
    }
    setStockDialogOpen(false);
    setStockConflict([]);
  }

  const selectedAddress = addresses.find((a) => a.id === selectedAddressId);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6 lg:flex-row lg:items-start">
      {/* Left column */}
      <div className="flex flex-1 flex-col gap-6">
        {/* 1. Delivery address */}
        <section className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <h2 className="mb-4 flex items-center gap-2 font-serif text-[16px] font-semibold text-ink">
            <MapPin className="size-4.5 text-leaf-700" aria-hidden="true" />
            Delivery address
          </h2>

          {addresses.length === 0 ? (
            <p className="text-[13.5px] text-mut">No saved addresses yet.</p>
          ) : (
            <div
              className="flex flex-col gap-2.5"
              role="radiogroup"
              aria-label="Saved addresses"
            >
              {addresses.map((addr) => {
                const checked = addr.id === selectedAddressId;
                return (
                  <label
                    key={addr.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                      checked
                        ? "border-gold-500 bg-gold-50 shadow-soft"
                        : "border-line bg-surface hover:border-line-2"
                    }`}
                  >
                    <input
                      type="radio"
                      name="address"
                      value={addr.id}
                      checked={checked}
                      onChange={() => {
                        setSelectedAddressId(addr.id);
                        setPayError(null);
                      }}
                      className="sr-only"
                    />
                    <div className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-current text-gold-600">
                      {checked && (
                        <div className="size-2.5 rounded-full bg-gold-600" />
                      )}
                    </div>
                    <div className="text-[13px] text-ink">
                      <p className="font-semibold">{addr.fullName}</p>
                      <p className="text-mut">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ""}
                      </p>
                      <p className="text-mut">
                        {addr.city}, {addr.postcode}
                      </p>
                      {addr.phone && (
                        <p className="text-mut">{addr.phone}</p>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => setAddAddrOpen(true)}
            className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-leaf-700 hover:text-leaf-900"
          >
            <Plus className="size-3.5" />
            Add new address
          </button>
        </section>

        {/* 2. Delivery method */}
        <section className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <h2 className="mb-4 font-serif text-[16px] font-semibold text-ink">Delivery method</h2>
          <DeliveryMethodRadio
            value={deliveryMethod}
            onChange={setDeliveryMethod}
            subtotalMinor={subtotalMinor}
          />
        </section>

        {/* 3. Payment */}
        <section className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <h2 className="mb-4 font-serif text-[16px] font-semibold text-ink">Payment</h2>
          <PaymentElement
            options={{ layout: "tabs" }}
          />
          {payError && (
            <p className="mt-3 rounded-md bg-blush px-3 py-2 text-[13px] text-danger">
              {payError}
            </p>
          )}
        </section>
      </div>

      {/* Right column — order summary */}
      <div className="w-full lg:w-[320px] lg:shrink-0">
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <h2 className="font-serif text-[16px] font-semibold text-ink">Order summary</h2>

          <ul className="mt-4 flex flex-col divide-y divide-line">
            {displayLines.map((item) => (
              <li key={item.key} className="flex items-center gap-2.5 py-2.5 first:pt-0 last:pb-0">
                <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-line bg-linear-to-br from-gold-50 to-butter/85">
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.image}
                      alt={item.title}
                      className="size-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                  ) : (
                    <MarketProductIllustration
                      id={illustrationIdFor(item.productId)}
                      className="max-w-full"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 text-[12.5px]">
                  <p className="truncate font-medium text-ink">{item.title}</p>
                  <p className="text-mut">Qty {item.quantity}</p>
                </div>
                <span className="tabular-nums text-[12.5px] font-semibold text-ink">
                  {formatPence(item.unitPriceMinor * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4 text-[13.5px]">
            <div className="flex items-center justify-between text-mut">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatPence(subtotalMinor)}</span>
            </div>
            <div className="flex items-center justify-between text-mut">
              <span>
                {deliveryMethod === "express" ? "Express delivery" : "Standard delivery"}
              </span>
              <span className="tabular-nums">
                {deliveryMinor === 0 ? (
                  <span className="text-leaf-700">Free</span>
                ) : (
                  formatPence(deliveryMinor)
                )}
              </span>
            </div>
            <div className="flex items-baseline justify-between border-t border-line pt-3">
              <span className="text-[15px] font-semibold text-ink">Total</span>
              <span className="font-serif text-[22px] font-bold text-ink tabular-nums">
                {formatPence(totalMinor)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !stripe || !elements}
            className="mt-5 w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 py-3.5 text-[14px] font-bold text-gold-ink shadow-gold disabled:opacity-60"
          >
            {submitting ? "Processing…" : `Pay ${formatPence(totalMinor)}`}
          </button>

          <div className="mt-3">
            <ProtectedPaymentNote />
          </div>
        </div>

        {selectedAddress && (
          <div className="mt-3 rounded-lg border border-line bg-surface p-3.5 text-[12px] text-mut">
            <p className="mb-0.5 font-semibold text-ink">Delivering to:</p>
            <p>{selectedAddress.fullName}</p>
            <p>
              {selectedAddress.line1}
              {selectedAddress.line2 ? `, ${selectedAddress.line2}` : ""}
            </p>
            <p>
              {selectedAddress.city}, {selectedAddress.postcode}
            </p>
          </div>
        )}
      </div>

      <AddressBookEntryDialog
        open={addAddrOpen}
        onOpenChange={setAddAddrOpen}
        onSaved={handleAddressSaved}
      />

      <OutOfStockDialog
        open={stockDialogOpen}
        items={stockConflict}
        onRemoveAndContinue={handleRemoveConflictAndContinue}
        onBackToBasket={() => {
          setStockDialogOpen(false);
          setStockConflict([]);
          router.push("/cart");
        }}
      />
    </form>
  );
}

/** Outer shell — mounts Stripe <Elements> with deferred-intent payment mode */
export function CheckoutClient({ initialAddresses, initialOrder }: CheckoutClientProps) {
  const { items } = useCart();
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilledOrderId = initialOrder?.id ?? searchParams.get("orderId") ?? undefined;

  // If cart is empty and no prefilled order, redirect back to market
  React.useEffect(() => {
    if (items.length === 0 && !prefilledOrderId) {
      const t = setTimeout(() => router.push("/market"), 1500);
      return () => clearTimeout(t);
    }
  }, [items.length, prefilledOrderId, router]);

  if (items.length === 0 && !prefilledOrderId) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-[14px] text-mut">Your basket is empty. Redirecting…</p>
      </div>
    );
  }

  const estimatedSubtotal = initialOrder
    ? initialOrder.items.reduce((s, i) => s + i.unitPriceMinor * i.qty, 0)
    : items.reduce((s, i) => s + i.unitPriceMinor * i.quantity, 0);

  // We use the "deferred intent" pattern: create Elements with mode="payment".
  // The PI is created on form submit via POST /api/v1/orders; Stripe then redirects on success.
  return (
    <div className="mx-auto max-w-[1100px]">
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Checkout
        </p>
        <h1 className="mt-1.5 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
          Complete your order
        </h1>
      </div>

      <Elements
        stripe={getStripePromise()}
        options={{
          mode: "payment",
          currency: "gbp",
          // Use estimated amount; real total comes from the PI created on submit
          amount: Math.max(100, estimatedSubtotal + 399),
          appearance: {
            theme: "flat" as const,
            variables: {
              // Matches --sv-leaf-900, --sv-surface, --sv-ink, --sv-danger
              colorPrimary: "#0D3123",
              colorBackground: "#FFFDF7",
              colorText: "#182720",
              colorDanger: "#B33A2B",
              borderRadius: "12px",
              fontFamily: "Inter, sans-serif",
            },
          },
        }}
      >
        <CheckoutForm
          addresses={initialAddresses}
          initialOrder={initialOrder}
          onOrderCreated={() => undefined}
        />
      </Elements>
    </div>
  );
}
