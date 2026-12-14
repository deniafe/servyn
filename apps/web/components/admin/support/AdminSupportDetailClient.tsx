"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";
import { AdminReportedConversationSheet } from "@/components/admin/messaging/AdminReportedConversationSheet";

interface SupportAiDraft {
  urgency: "low" | "medium" | "high" | "urgent";
  category: string;
  summary: string;
  suggestedQueue: string;
  draftReply: string;
  internalChecklist: string[];
}

interface TicketNote {
  id: string;
  adminId: string;
  text: string;
  createdAt: string; // ISO
  reportId?: string;
  subjectKind?: string;
  subjectId?: string;
}

export interface SupportTicketDetail {
  id: string;
  subject: string;
  body: string | null;
  state: string;
  queue: string;
  notes: TicketNote[];
  createdAt: string; // ISO
}

interface Props {
  ticket: SupportTicketDetail;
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

const ALL_QUEUES = [
  "general",
  "payments",
  "disputes",
  "safety",
  "technical",
  "listing_reports",
] as const;

export function AdminSupportDetailClient({ ticket }: Props) {
  const router = useRouter();
  const [note, setNote] = React.useState("");
  const [queue, setQueue] = React.useState(ticket.queue);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [aiDraft, setAiDraft] = React.useState<SupportAiDraft | null>(null);
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiError, setAiError] = React.useState<string | null>(null);

  async function handleGenerateAiDraft() {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/v1/admin/ai/support-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId: ticket.id }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: SupportAiDraft;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(extractApiError(json, "Could not generate AI draft."));
      }
      setAiDraft(json.data);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Could not generate AI draft.");
    } finally {
      setAiLoading(false);
    }
  }

  async function sendAction(body: Record<string, string>) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/support/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    await sendAction({ action: "add_note", note });
    setNote("");
  }

  async function handleAssignQueue() {
    await sendAction({ action: "assign_queue", queue });
  }

  async function handleResolve() {
    await sendAction({ action: "resolve" });
  }

  const reportedMessageNote =
    ticket.queue === "listing_reports"
      ? ticket.notes.find(
          (n): n is TicketNote & { subjectKind: "message"; subjectId: string } =>
            n.subjectKind === "message" && typeof n.subjectId === "string" && n.subjectId.length > 0,
        )
      : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {/* Main content */}
      <div className="space-y-6">
        {/* Ticket body */}
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <div className="mb-3 flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${STATE_PILL[ticket.state] ?? "bg-surface-2 text-mut"}`}
            >
              {ticket.state.replace(/_/g, " ")}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${QUEUE_PILL[ticket.queue] ?? "bg-surface-2 text-mut"}`}
            >
              {ticket.queue.replace(/_/g, " ")}
            </span>
            <span className="ml-auto text-[12px] text-mut">
              {new Date(ticket.createdAt).toLocaleString("en-GB")}
            </span>
          </div>
          <p className="whitespace-pre-wrap text-[13.5px] leading-[1.6] text-ink-2">
            {ticket.body ?? <span className="text-mut italic">No body provided.</span>}
          </p>
        </div>

        {/* Notes thread */}
        <div>
          <p className="mb-3 text-[12px] font-bold uppercase tracking-[0.1em] text-mut">
            Admin notes ({ticket.notes.length})
          </p>
          {ticket.notes.length === 0 ? (
            <p className="text-[13.5px] text-mut">No notes yet.</p>
          ) : (
            <div className="space-y-3">
              {ticket.notes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-lg border border-line bg-surface-2 px-4 py-3"
                >
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="text-[11.5px] text-ink-2">
                      {n.adminId.slice(0, 10)}…
                    </span>
                    <span className="text-[12px] text-mut">
                      {new Date(n.createdAt).toLocaleString("en-GB")}
                    </span>
                  </div>
                  <p className="text-[13.5px] text-ink">{n.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* AI Reply Drafter (human approves & sends) */}
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-gold-600" aria-hidden />
              <p className="font-serif text-[1.05rem] font-semibold text-ink">
                AI reply assistant
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateAiDraft}
              disabled={aiLoading}
              className="rounded-full border border-line-2 bg-surface-2 px-3.5 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-50"
            >
              {aiLoading ? "Drafting…" : aiDraft ? "Regenerate draft" : "Draft reply with AI"}
            </button>
          </div>
          {aiError && (
            <p className="mt-3 rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d" role="alert">
              {aiError}
            </p>
          )}
          {aiDraft && (
            <div className="mt-4 space-y-3 rounded-md border border-line bg-surface-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-butter px-2.5 py-0.5 text-[11px] font-semibold uppercase text-butter-d">
                  {aiDraft.urgency}
                </span>
                <span className="rounded-full bg-sky px-2.5 py-0.5 text-[11px] font-semibold text-sky-d">
                  Suggested queue: {aiDraft.suggestedQueue.replace(/_/g, " ")}
                </span>
              </div>
              <p className="text-[13px] font-medium text-ink">{aiDraft.summary}</p>
              <div className="rounded-md border border-line bg-surface p-3">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-mut">
                  Draft reply (review before sending)
                </p>
                <p className="whitespace-pre-wrap text-[13px] leading-[1.55] text-ink-2">
                  {aiDraft.draftReply}
                </p>
              </div>
              {aiDraft.internalChecklist.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-mut">
                  {aiDraft.internalChecklist.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setNote(aiDraft.draftReply)}
                  className="rounded-full bg-leaf-900 px-3.5 py-1.5 text-[12.5px] font-medium text-cream hover:bg-leaf-800"
                >
                  Copy into note box
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Add note form */}
        <form onSubmit={handleAddNote} className="space-y-3">
          <label className="block text-[12.5px] font-semibold text-ink-2">
            Add internal note
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Write an internal note…"
            className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
          {error && (
            <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">
              {error}
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading || !note.trim()}
              className="rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
            >
              {loading ? "Saving…" : "Add note"}
            </button>
          </div>
        </form>
      </div>

      {/* Sidebar actions */}
      <div className="space-y-4">
        {reportedMessageNote && (
          <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
            <p className="mb-2 text-[12.5px] font-semibold text-ink-2">
              Reported conversation
            </p>
            <p className="mb-3 text-[12px] text-mut">
              Opening the viewer logs an access entry in the audit trail.
            </p>
            <AdminReportedConversationSheet
              conversationId={reportedMessageNote.subjectId}
              ticketId={ticket.id}
            />
          </div>
        )}

        {/* Assign queue */}
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="mb-3 text-[12.5px] font-semibold text-ink-2">Assign queue</p>
          <select
            value={queue}
            onChange={(e) => setQueue(e.target.value)}
            className="mb-3 w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          >
            {ALL_QUEUES.map((q) => (
              <option key={q} value={q}>
                {q.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <button
            onClick={handleAssignQueue}
            disabled={loading}
            className="w-full rounded-full bg-sky px-4 py-2 text-[13px] font-medium text-sky-d hover:opacity-90 disabled:opacity-50"
          >
            {loading ? "Saving…" : "Assign queue"}
          </button>
        </div>

        {/* Resolve */}
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="mb-2 text-[12.5px] font-semibold text-ink-2">Resolution</p>
          <p className="mb-3 text-[12.5px] text-mut">
            Marking as resolved will close the ticket and notify the user.
          </p>
          <button
            onClick={handleResolve}
            disabled={loading || ticket.state === "resolved" || ticket.state === "closed"}
            className="w-full rounded-full bg-mint px-4 py-2 text-[13px] font-medium text-mint-d hover:opacity-90 disabled:opacity-50"
          >
            {ticket.state === "resolved" ? "Already resolved" : "Resolve ticket"}
          </button>
        </div>
      </div>
    </div>
  );
}
