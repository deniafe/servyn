"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { ExternalLink, FileText, X } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

interface Props {
  verificationId: string;
  kind: string;
  objectKey: string | null;
}

function isPdfKey(key: string): boolean {
  return key.toLowerCase().endsWith(".pdf");
}

export function AdminDocumentViewerSheet({ verificationId, kind, objectKey }: Props) {
  const [open, setOpen] = React.useState(false);
  const [url, setUrl] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!objectKey) return null;

  async function loadDocument() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/verifications/${verificationId}/document-url`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiError(data, "Could not load document"));
      }
      const payload = (data as { data?: { url?: string; streamUrl?: string } }).data;
      const signedUrl = payload?.streamUrl ?? payload?.url;
      if (!signedUrl) throw new Error("No document URL returned");
      setUrl(signedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load document");
    } finally {
      setLoading(false);
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      void loadDocument();
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
        >
          <FileText className="size-3" aria-hidden />
          View doc
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-200 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-200 flex w-[min(560px,96vw)] flex-col border-l border-line bg-surface shadow-drawer">
          <div className="flex items-start justify-between border-b border-line p-5">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink capitalize">
                {kind.replace(/_/g, " ")} document
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[12px] text-mut break-all">
                {objectKey}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {loading && (
              <div className="flex h-64 items-center justify-center rounded-md border border-line bg-surface-2 text-[13px] text-mut">
                Generating signed document URL…
              </div>
            )}
            {error && (
              <div className="rounded-md bg-blush px-4 py-3 text-[13px] text-blush-d">
                {error}
              </div>
            )}
            {url && !loading && (
              isPdfKey(objectKey) ? (
                <iframe
                  src={url}
                  title={`${kind} verification document`}
                  className="h-[70vh] w-full rounded-md border border-line bg-cream"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={url}
                  alt={`${kind} verification document`}
                  className="max-h-[70vh] w-full rounded-md border border-line object-contain bg-cream"
                />
              )
            )}
          </div>

          {url && (
            <div className="flex justify-end border-t border-line bg-surface-2 px-5 py-3">
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface px-4 py-1.5 text-[12.5px] font-medium text-ink-2 hover:text-ink"
              >
                <ExternalLink className="size-3.5" aria-hidden />
                Open in new tab
              </a>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
