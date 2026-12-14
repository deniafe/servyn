"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { ExportReadyDialog } from "./ExportReadyDialog";
import { ExportFailedDialog } from "./ExportFailedDialog";

interface Props {
  exportJobId: string;
  format: "csv" | "pdf";
  onComplete: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}

export function ExportStatusPoller({
  exportJobId,
  format,
  onComplete,
  onRetry,
  onDismiss,
}: Props) {
  const [state, setState] = React.useState<"pending" | "processing" | "completed" | "failed">("pending");
  const [readyOpen, setReadyOpen] = React.useState(false);
  const [failedOpen, setFailedOpen] = React.useState(false);

  React.useEffect(() => {
    if (state === "completed" || state === "failed") return;

    const poll = async () => {
      try {
        const res = await fetch(`/api/v1/vendor/exports/${exportJobId}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok: boolean;
          data?: { export: { state: string } };
        };
        if (!data.ok || !data.data) return;
        const rawState = data.data.export.state;
        if (
          rawState === "pending" ||
          rawState === "processing" ||
          rawState === "completed" ||
          rawState === "failed"
        ) {
          setState(rawState);
          if (rawState === "completed") {
            setReadyOpen(true);
            onComplete();
          } else if (rawState === "failed") {
            setFailedOpen(true);
          }
        }
      } catch {
        // silent — keep polling
      }
    };

    void poll();
    const interval = setInterval(() => { void poll(); }, 5000);
    return () => clearInterval(interval);
  }, [exportJobId, state, onComplete]);

  if (state === "completed" || state === "failed") {
    return (
      <>
        <ExportReadyDialog
          open={readyOpen}
          onOpenChange={(nextOpen) => {
            setReadyOpen(nextOpen);
            if (!nextOpen) onDismiss();
          }}
          exportJobId={exportJobId}
          format={format}
        />
        <ExportFailedDialog
          open={failedOpen}
          onOpenChange={(nextOpen) => {
            setFailedOpen(nextOpen);
            if (!nextOpen) onDismiss();
          }}
          onRetry={onRetry}
        />
      </>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-md border border-gold-300 bg-gold-50 px-4 py-3">
      <Loader2 className="size-4 shrink-0 animate-spin text-gold-600" aria-hidden="true" />
      <div>
        <p className="text-[13px] font-semibold text-ink">
          {state === "pending" ? "Export queued…" : "Generating export…"}
        </p>
        <p className="text-[12px] text-mut">
          Your {format.toUpperCase()} is being prepared. This usually takes a few seconds.
        </p>
      </div>
    </div>
  );
}
