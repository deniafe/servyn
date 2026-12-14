"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

interface EmergencyContact {
  name: string;
  phone: string;
}

interface EmergencyContactDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: EmergencyContact | null;
  onSave: (contact: EmergencyContact) => void;
}

export function EmergencyContactDialog({
  open,
  onOpenChange,
  initial,
  onSave,
}: EmergencyContactDialogProps) {
  const [name, setName] = React.useState(initial?.name ?? "");
  const [phone, setPhone] = React.useState(initial?.phone ?? "");

  // Sync initial values when the dialog opens. The pattern is intentional —
  // this dialog is a controlled form reset, not a derived-state sync.
  React.useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setName(initial?.name ?? "");
      setPhone(initial?.phone ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const isValid = name.trim().length > 0 && phone.trim().length >= 7;

  function handleSave() {
    if (!isValid) return;
    onSave({ name: name.trim(), phone: phone.trim() });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="font-serif text-[1.1rem]">Emergency contact</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label
              htmlFor="ec-name"
              className="block text-[12.5px] font-semibold text-ink-2"
            >
              Contact name
            </label>
            <input
              id="ec-name"
              type="text"
              autoComplete="name"
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Jane Smith"
              className="mt-1 w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink outline-none focus:border-gold-500 focus:bg-surface"
            />
          </div>
          <div>
            <label
              htmlFor="ec-phone"
              className="block text-[12.5px] font-semibold text-ink-2"
            >
              Phone number
            </label>
            <input
              id="ec-phone"
              type="tel"
              autoComplete="tel"
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 07700 900000"
              className="mt-1 w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink outline-none focus:border-gold-500 focus:bg-surface"
            />
          </div>
        </div>

        <DialogFooter className="mt-2">
          <button
            type="button"
            disabled={!isValid}
            onClick={handleSave}
            className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Save contact
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
