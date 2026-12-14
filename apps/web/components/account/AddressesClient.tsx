"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { AddressDto } from "@servyn/shared";
import { toast } from "@/lib/toast";

interface Props {
  initialAddresses: AddressDto[];
}

const EMPTY_FORM = {
  fullName: "",
  line1: "",
  line2: "",
  city: "",
  postcode: "",
  phone: "",
  makeDefault: false,
};

const INPUT_CLASS =
  "w-full rounded-md border border-line-2 bg-surface px-3 py-2 text-[13.5px] text-ink focus:border-leaf-500 focus:outline-none";

export function AddressesClient({ initialAddresses }: Props) {
  const router = useRouter();
  const [addresses, setAddresses] = React.useState(initialAddresses);
  const [adding, setAdding] = React.useState(initialAddresses.length === 0);
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function field<K extends keyof typeof EMPTY_FORM>(key: K, value: (typeof EMPTY_FORM)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          line1: form.line1.trim(),
          line2: form.line2.trim() || undefined,
          city: form.city.trim(),
          postcode: form.postcode.trim(),
          phone: form.phone.trim() || undefined,
          country: "GB",
          saveForFuture: form.makeDefault,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { address: AddressDto };
        error?: { message: string };
      };
      if (!json.ok || !json.data) {
        setError(json.error?.message ?? "Could not save this address.");
        return;
      }
      setForm(EMPTY_FORM);
      setAdding(false);
      toast.success("Address saved.");
      router.refresh();
      const saved = json.data.address;
      setAddresses((prev) => [
        saved,
        ...prev.map((a) => (saved.isDefault || form.makeDefault ? { ...a, isDefault: false } : a)),
      ]);
    } catch {
      setError("Network error. Please check your connection.");
    } finally {
      setPending(false);
    }
  }

  async function remove(id: string) {
    const res = await fetch(`/api/v1/addresses/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Could not remove this address.");
      return;
    }
    setAddresses((prev) => prev.filter((a) => a.id !== id));
    toast.success("Address removed.");
    router.refresh();
  }

  async function makeDefault(id: string) {
    const res = await fetch(`/api/v1/addresses/${encodeURIComponent(id)}/default`, {
      method: "PATCH",
    });
    if (!res.ok) {
      toast.error("Could not update your default address.");
      return;
    }
    setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {addresses.length === 0 && !adding ? (
        <p className="rounded-lg border border-line bg-surface p-6 text-[13.5px] text-mut">
          You have no saved addresses yet.
        </p>
      ) : null}

      {addresses.map((a) => (
        <section
          key={a.id}
          className="rounded-lg border border-line bg-surface p-5 shadow-soft"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="text-[13.5px] leading-relaxed text-ink">
              <p className="font-semibold">
                {a.fullName}
                {a.isDefault ? (
                  <span className="ml-2 rounded-full bg-leaf-50 px-2 py-0.5 text-[11px] font-semibold text-leaf-700">
                    Default
                  </span>
                ) : null}
              </p>
              <p className="text-ink-2">{a.line1}</p>
              {a.line2 ? <p className="text-ink-2">{a.line2}</p> : null}
              <p className="text-ink-2">
                {a.city}, {a.postcode}
              </p>
              {a.phone ? <p className="text-mut">{a.phone}</p> : null}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              {!a.isDefault ? (
                <button
                  type="button"
                  onClick={() => void makeDefault(a.id)}
                  className="cursor-pointer text-[12.5px] font-semibold text-leaf-700 underline underline-offset-2"
                >
                  Make default
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void remove(a.id)}
                className="cursor-pointer text-[12.5px] font-semibold text-blush-d underline underline-offset-2"
              >
                Remove
              </button>
            </div>
          </div>
        </section>
      ))}

      {adding ? (
        <form
          onSubmit={save}
          className="space-y-3 rounded-lg border border-line bg-surface p-5 shadow-soft"
        >
          <h2 className="font-serif text-base font-semibold text-ink">New address</h2>
          <input
            required
            aria-label="Full name"
            placeholder="Full name"
            value={form.fullName}
            onChange={(e) => field("fullName", e.target.value)}
            className={INPUT_CLASS}
          />
          <input
            required
            aria-label="Address line 1"
            placeholder="Address line 1"
            value={form.line1}
            onChange={(e) => field("line1", e.target.value)}
            className={INPUT_CLASS}
          />
          <input
            aria-label="Address line 2"
            placeholder="Address line 2 (optional)"
            value={form.line2}
            onChange={(e) => field("line2", e.target.value)}
            className={INPUT_CLASS}
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              aria-label="Town or city"
              placeholder="Town or city"
              value={form.city}
              onChange={(e) => field("city", e.target.value)}
              className={INPUT_CLASS}
            />
            <input
              required
              aria-label="Postcode"
              placeholder="Postcode"
              value={form.postcode}
              onChange={(e) => field("postcode", e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <input
            type="tel"
            aria-label="Phone"
            placeholder="Phone (optional)"
            value={form.phone}
            onChange={(e) => field("phone", e.target.value)}
            className={INPUT_CLASS}
          />
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
            <input
              type="checkbox"
              checked={form.makeDefault}
              onChange={(e) => field("makeDefault", e.target.checked)}
              className="accent-leaf-700"
            />
            Make this my default address
          </label>
          {error ? (
            <p role="alert" className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">
              {error}
            </p>
          ) : null}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className="cursor-pointer rounded-full bg-leaf-900 px-5 py-2.5 text-[13.5px] font-semibold text-cream transition-colors hover:bg-leaf-800 disabled:opacity-50"
            >
              {pending ? "Saving…" : "Save address"}
            </button>
            {addresses.length > 0 ? (
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="cursor-pointer rounded-full border border-line-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2 hover:bg-leaf-50"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="cursor-pointer rounded-full border border-line-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2 transition-colors hover:border-leaf-500 hover:bg-leaf-50"
        >
          Add an address
        </button>
      )}
    </div>
  );
}
