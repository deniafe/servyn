"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";

interface Props {
  initialValue: boolean;
}

export function MarketingConsentToggle({ initialValue }: Props) {
  const router = useRouter();
  const [value, setValue] = React.useState(initialValue);
  const [saving, setSaving] = React.useState(false);

  async function toggle() {
    const newValue = !value;
    setSaving(true);
    try {
      const res = await fetch("/api/v1/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketingOptIn: newValue }),
      });

      if (!res.ok) {
        toast.error("Failed to update preference. Please try again.");
        return;
      }

      setValue(newValue);
      toast.success(newValue ? "Marketing emails enabled." : "Marketing emails disabled.");
      router.refresh();
    } catch {
      toast.error("Network error. Please check your connection.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label="Marketing emails"
        onClick={toggle}
        disabled={saving}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:opacity-50 ${
          value ? "bg-leaf-700" : "bg-line"
        }`}
      >
        <span
          className={`pointer-events-none inline-block size-5 rounded-full bg-surface shadow-soft transition-transform ${
            value ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
      <span className="text-[13.5px] text-ink">
        {value ? "Marketing emails on" : "Marketing emails off"}
      </span>
    </div>
  );
}
