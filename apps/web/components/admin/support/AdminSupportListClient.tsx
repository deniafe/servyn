"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { AdminReportedConversationSheet } from "@/components/admin/messaging/AdminReportedConversationSheet";

export interface SupportTicketRow {
  id: string;
  subject: string;
  state: string;
  queue: string;
  createdAt: string; // ISO
  notes?: unknown; // may contain { subjectKind, subjectId, reportId } from U32 reports
}

interface Props {
  tickets: SupportTicketRow[];
}

const STATE_PILL: Record<string, string> = {
  open: "bg-blush text-blush-d",
  in_progress: "bg-butter text-butter-d",
  resolved: "bg-mint text-mint-d",
  closed: "bg-surface-2 text-mut",
};

const QUEUE_PILL: Record<string, string> = {
  general: "bg-sky text-sky-d",
  payments: "bg-mint text-mint-d",
  disputes: "bg-blush text-blush-d",
  safety: "bg-blush text-blush-d",
  technical: "bg-butter text-butter-d",
  listing_reports: "bg-sky text-sky-d",
};

const QUEUE_TABS = [
  { value: "all", label: "All" },
  { value: "general", label: "General" },
  { value: "payments", label: "Payments" },
  { value: "disputes", label: "Disputes" },
  { value: "safety", label: "Safety" },
  { value: "technical", label: "Technical" },
  { value: "listing_reports", label: "Listing reports" },
];

const STATE_FILTERS = ["all", "open", "in_progress", "resolved", "closed"];

export function AdminSupportListClient({ tickets }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeQueue = searchParams.get("queue") ?? "all";
  const activeState = searchParams.get("state") ?? "all";

  function pushParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([k, v]) => {
      if (v && v !== "all") params.set(k, v);
      else params.delete(k);
    });
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div>
      {/* Queue tabs */}
      <div className="mb-4 flex items-center gap-1 overflow-x-auto rounded-full border border-line bg-surface p-1">
        {QUEUE_TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => pushParams({ queue: t.value, state: activeState })}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors ${
              activeQueue === t.value
                ? "bg-leaf-900 text-cream"
                : "text-ink-2 hover:bg-surface-2"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* State filter */}
      <div className="mb-5 flex items-center gap-2">
        <span className="text-[12px] font-semibold text-mut">State:</span>
        <div className="flex gap-1">
          {STATE_FILTERS.map((s) => (
            <button
              key={s}
              onClick={() => pushParams({ queue: activeQueue, state: s })}
              className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                activeState === s
                  ? "bg-ink text-cream"
                  : "border border-line-2 text-ink-2 hover:bg-surface-2"
              }`}
            >
              {s === "all" ? "All" : s.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      </div>

      {tickets.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <p className="font-serif text-[1.1rem] font-semibold text-ink">No tickets found</p>
          <p className="mt-1 text-[13.5px] text-mut">
            Try adjusting your queue or state filter.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="bg-leaf-900">
                {["Subject", "Queue", "State", "Received"].map((h) => (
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
              {tickets.map((t, i) => (
                <tr
                  key={t.id}
                  className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                >
                  <td className="px-4 py-2.5">
                    <Link
                      href={`/admin/support/${t.id}`}
                      className="font-medium text-leaf-700 hover:text-leaf-900 hover:underline"
                    >
                      {t.subject}
                    </Link>
                    {t.queue === "listing_reports" && (() => {
                      // If the notes contain a message-kind report, show the conversation viewer
                      const notesArr = Array.isArray(t.notes) ? t.notes : [];
                      const msgReport = notesArr.find(
                        (n): n is { subjectKind: string; subjectId: string } =>
                          typeof n === "object" &&
                          n !== null &&
                          (n as Record<string, unknown>)["subjectKind"] === "message",
                      );
                      if (!msgReport) return null;
                      return (
                        <span className="ml-2">
                          <AdminReportedConversationSheet
                            conversationId={msgReport.subjectId}
                            ticketId={t.id}
                          />
                        </span>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${QUEUE_PILL[t.queue] ?? "bg-surface-2 text-mut"}`}
                    >
                      {t.queue.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${STATE_PILL[t.state] ?? "bg-surface-2 text-mut"}`}
                    >
                      {t.state.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-mut" suppressHydrationWarning>
                    {new Date(t.createdAt).toLocaleDateString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
