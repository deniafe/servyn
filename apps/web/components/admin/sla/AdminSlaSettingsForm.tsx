"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { extractApiError } from "@/components/admin/admin-fetch";

export interface SlaConfigEntry {
  queue: string;
  targetHours: number;
  assigneeEmail?: string;
}

interface Props {
  config: SlaConfigEntry[] | null;
}

const ALL_QUEUES = [
  { key: "disputes", label: "Disputes" },
  { key: "verifications", label: "Verifications" },
  { key: "support_general", label: "Support — General" },
  { key: "support_payments", label: "Support — Payments" },
  { key: "support_safety", label: "Support — Safety" },
  { key: "support_technical", label: "Support — Technical" },
  { key: "listings", label: "Listings / Moderation" },
  { key: "safeguarding", label: "Safeguarding" },
];

type FormState = Record<string, { targetHours: number; assigneeEmail: string }>;

function buildDefault(config: SlaConfigEntry[] | null): FormState {
  const defaults: Record<string, { targetHours: number; assigneeEmail: string }> = {};
  ALL_QUEUES.forEach(({ key }) => {
    defaults[key] = { targetHours: 24, assigneeEmail: "" };
  });
  if (config) {
    config.forEach((entry) => {
      if (defaults[entry.queue]) {
        defaults[entry.queue] = {
          targetHours: entry.targetHours,
          assigneeEmail: entry.assigneeEmail ?? "",
        };
      }
    });
  }
  return defaults;
}

export function AdminSlaSettingsForm({ config }: Props) {
  const router = useRouter();
  const [form, setForm] = React.useState<FormState>(() => buildDefault(config));
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  function handleChange(
    queue: string,
    field: "targetHours" | "assigneeEmail",
    value: string | number,
  ) {
    setForm((prev) => ({
      ...prev,
      [queue]: { ...prev[queue]!, [field]: value },
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSaved(false);

    const payload: SlaConfigEntry[] = ALL_QUEUES.map(({ key }) => {
      const trimmedEmail = form[key]!.assigneeEmail?.trim();
      return {
        queue: key,
        targetHours: form[key]!.targetHours,
        ...(trimmedEmail ? { assigneeEmail: trimmedEmail } : {}),
      };
    });

    try {
      const res = await fetch("/api/v1/admin/sla-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-[720px]">
      <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
        <table className="w-full text-[13.5px]">
          <thead>
            <tr className="bg-leaf-900">
              {["Queue", "Target hours", "Assignee email"].map((h) => (
                <th
                  key={h}
                  className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ALL_QUEUES.map(({ key, label }, i) => (
              <tr
                key={key}
                className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
              >
                <td className="px-4 py-2.5 font-medium text-ink">{label}</td>
                <td className="px-4 py-2.5">
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={form[key]?.targetHours ?? 24}
                    onChange={(e) =>
                      handleChange(key, "targetHours", Number(e.target.value))
                    }
                    className="w-24 rounded-md border border-line-2 bg-transparent px-2 py-1.5 text-[13px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                  />
                </td>
                <td className="px-4 py-2.5">
                  <input
                    type="email"
                    value={form[key]?.assigneeEmail ?? ""}
                    onChange={(e) => handleChange(key, "assigneeEmail", e.target.value)}
                    placeholder="ops@servyn.co.uk"
                    className="w-full max-w-[260px] rounded-md border border-line-2 bg-transparent px-2 py-1.5 text-[13px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {error && (
        <p className="mt-4 rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">
          {error}
        </p>
      )}
      {saved && (
        <p className="mt-4 rounded-md bg-mint px-3 py-2 text-[12.5px] text-mint-d">
          SLA settings saved.
        </p>
      )}

      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          disabled={loading}
          className="rounded-full bg-leaf-900 px-5 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
        >
          {loading ? "Saving…" : "Save SLA settings"}
        </button>
      </div>
    </form>
  );
}
