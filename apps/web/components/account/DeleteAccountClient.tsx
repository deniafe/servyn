"use client";

import * as React from "react";
import { toast } from "@/lib/toast";

interface Blocker {
  code: string;
  message: string;
}

interface Props {
  blockers: Blocker[];
  existingRequestedAt: string | null;
}

export function DeleteAccountClient({ blockers, existingRequestedAt }: Props) {
  const [reason, setReason] = React.useState("");
  const [confirmText, setConfirmText] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [requestedAt, setRequestedAt] = React.useState<string | null>(existingRequestedAt);
  const [error, setError] = React.useState<string | null>(null);

  if (requestedAt) {
    return (
      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="font-serif text-base font-semibold text-ink">Deletion request received</h2>
        <p className="mt-2 text-[13.5px] text-ink-2">
          We received your request on {new Date(requestedAt).toLocaleDateString("en-GB")}. Our team
          will review it and email you once it is complete.
        </p>
      </section>
    );
  }

  if (blockers.length > 0) {
    return (
      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="font-serif text-base font-semibold text-ink">
          Finish these first
        </h2>
        <ul className="mt-3 space-y-2">
          {blockers.map((b) => (
            <li key={b.code} className="rounded-md bg-blush px-3 py-2 text-[13px] text-blush-d">
              {b.message}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (confirmText.trim().toUpperCase() !== "DELETE") return;
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/account/deletion-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true, reason: reason.trim() || undefined }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { request: { createdAt: string } };
        error?: { message: string };
      };
      if (!json.ok || !json.data) {
        setError(json.error?.message ?? "Could not submit your request. Please try again.");
        return;
      }
      setRequestedAt(new Date(json.data.request.createdAt).toISOString());
      toast.success("Deletion request sent.");
    } catch {
      setError("Network error. Please check your connection.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-lg border border-line bg-surface p-6 shadow-soft">
      <h2 className="font-serif text-base font-semibold text-ink">Request deletion</h2>
      <p className="mt-1 text-[13px] text-mut">
        This cannot be undone once we process it. Your listings, saved items and messages will be
        removed.
      </p>

      <label className="mt-4 block text-[13px] font-semibold text-ink" htmlFor="delete-reason">
        Why are you leaving? (optional)
      </label>
      <textarea
        id="delete-reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={1000}
        rows={3}
        className="mt-1 w-full rounded-md border border-line-2 bg-surface px-3 py-2 text-[13.5px] text-ink focus:border-leaf-500 focus:outline-none"
      />

      <label className="mt-4 block text-[13px] font-semibold text-ink" htmlFor="delete-confirm">
        Type DELETE to confirm
      </label>
      <input
        id="delete-confirm"
        value={confirmText}
        onChange={(e) => setConfirmText(e.target.value)}
        autoComplete="off"
        className="mt-1 w-full rounded-md border border-line-2 bg-surface px-3 py-2 text-[13.5px] text-ink focus:border-leaf-500 focus:outline-none"
      />

      {error ? (
        <p role="alert" className="mt-3 rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending || confirmText.trim().toUpperCase() !== "DELETE"}
        className="mt-5 inline-flex cursor-pointer items-center rounded-full bg-leaf-900 px-5 py-2.5 text-[13.5px] font-semibold text-cream transition-colors hover:bg-leaf-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Sending…" : "Request account deletion"}
      </button>
    </form>
  );
}
