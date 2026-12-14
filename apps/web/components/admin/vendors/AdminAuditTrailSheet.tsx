"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { ClipboardList, X } from "lucide-react";

export interface VendorAuditEntry {
  id: string;
  actorId: string;
  action: string;
  metadata: unknown;
  at: number;
}

interface Props {
  businessName: string;
  entries: VendorAuditEntry[];
}

export function AdminAuditTrailSheet({ businessName, entries }: Props) {
  const [open, setOpen] = React.useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
        >
          <ClipboardList className="size-3.5" aria-hidden />
          Audit trail ({entries.length})
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-200 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-200 flex w-[min(460px,94vw)] flex-col border-l border-line bg-surface shadow-drawer">
          <div className="flex items-start justify-between border-b border-line p-5">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Audit trail
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[12.5px] text-mut">
                Recent admin actions for {businessName}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {entries.length === 0 ? (
              <p className="text-[13px] text-mut">No audit entries recorded for this vendor.</p>
            ) : (
              <ul className="space-y-3">
                {entries.map((entry) => (
                  <li
                    key={entry.id}
                    className="rounded-md border border-line bg-surface-2 p-3.5 text-[12.5px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{entry.action}</span>
                      <span className="text-[11.5px] text-mut">
                        {new Date(entry.at).toLocaleString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-mut">
                      Actor: <span className="text-ink-2">{entry.actorId.slice(0, 12)}…</span>
                    </p>
                    {entry.metadata !== null && entry.metadata !== undefined && (
                      <pre className="mt-2 overflow-x-auto rounded-sm bg-surface p-2 text-[11px] text-ink-2">
                        {JSON.stringify(entry.metadata, null, 2)}
                      </pre>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
