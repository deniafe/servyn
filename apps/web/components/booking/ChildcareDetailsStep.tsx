"use client";

import * as React from "react";
import { Plus, Trash2, Phone } from "lucide-react";
import type { ChildcareDetails } from "@servyn/shared";
import { EmergencyContactDialog } from "./EmergencyContactDialog";

interface ChildDetails {
  firstName: string;
  ageYears: number;
}

interface ChildcareDetailsStepProps {
  value: ChildcareDetails | null;
  onChange: (value: ChildcareDetails) => void;
  vendorName: string;
  /** Called whenever the form validity changes — wizard gates the consent button on this */
  onValidityChange?: (isValid: boolean) => void;
  /** Ref populated with a snapshot getter so the wizard can read form state at consent time */
  snapshotRef?: React.RefObject<(() => { guardianName: string; children: { firstName: string; ageYears: number }[]; ec: { name: string; phone: string } | null }) | null>;
}

function emptyChild(): ChildDetails {
  return { firstName: "", ageYears: 0 };
}

export function ChildcareDetailsStep({
  value,
  onChange,
  vendorName,
  onValidityChange,
  snapshotRef,
}: ChildcareDetailsStepProps) {
  const [guardianName, setGuardianName] = React.useState(value?.guardianName ?? "");
  const [children, setChildren] = React.useState<ChildDetails[]>(
    value?.children && value.children.length > 0 ? value.children : [emptyChild()],
  );
  const [ecOpen, setEcOpen] = React.useState(false);
  // Track emergency contact locally so it's available before consent is confirmed.
  // After consent the value flows through `value` from the wizard state.
  const [localEc, setLocalEc] = React.useState<{ name: string; phone: string } | null>(
    value ? { name: value.emergencyContactName, phone: value.emergencyContactPhone } : null,
  );
  const emergencyContact = value?.parentalConsentGiven
    ? { name: value.emergencyContactName, phone: value.emergencyContactPhone }
    : localEc;

  // Validity: guardian name filled, at least one child with a first name, emergency contact set
  const isFormReady =
    guardianName.trim().length > 0 &&
    children.length > 0 &&
    children.every((c) => c.firstName.trim().length > 0) &&
    (emergencyContact?.name?.trim().length ?? 0) > 0 &&
    (emergencyContact?.phone?.trim().length ?? 0) >= 7;

  // Notify parent whenever validity changes
  React.useEffect(() => {
    onValidityChange?.(isFormReady);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFormReady]);

  // Expose a snapshot getter so the wizard can read form state at consent-confirmation time
  React.useEffect(() => {
    if (snapshotRef) {
      snapshotRef.current = () => ({
        guardianName: guardianName.trim(),
        children,
        ec: localEc,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guardianName, children, localEc, snapshotRef]);

  // Push updates upward whenever local state changes (but only if parental consent already given)
  React.useEffect(() => {
    if (!value?.parentalConsentGiven) return;
    if (!guardianName.trim() || children.some((c) => !c.firstName.trim())) return;
    if (!emergencyContact?.name || !emergencyContact.phone) return;
    onChange({
      guardianName: guardianName.trim(),
      emergencyContactName: emergencyContact.name,
      emergencyContactPhone: emergencyContact.phone,
      children,
      parentalConsentGiven: true,
      consentGivenAt: value.consentGivenAt,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guardianName, children]);

  function handleSaveEmergencyContact(contact: { name: string; phone: string }) {
    setLocalEc(contact);
    if (value?.parentalConsentGiven) {
      // Consent already given — update emergency contact in-place
      onChange({
        ...value,
        emergencyContactName: contact.name,
        emergencyContactPhone: contact.phone,
      });
    }
    // If consent not yet given, localEc holds the contact until ParentalConsentDialog
    // confirms. The wizard reads guardianName/children/localEc via getFormSnapshot()
    // when building the childcareDetails object at consent time.
  }

  function addChild() {
    if (children.length >= 10) return;
    setChildren((prev) => [...prev, emptyChild()]);
  }

  function removeChild(index: number) {
    if (children.length <= 1) return;
    setChildren((prev) => prev.filter((_, i) => i !== index));
  }

  function updateChild(index: number, field: keyof ChildDetails, val: string | number) {
    setChildren((prev) =>
      prev.map((c, i) => (i === index ? { ...c, [field]: val } : c)),
    );
  }

  return (
    <div className="space-y-5">
      {/* Privacy note */}
      <p className="text-[11.5px] text-mut">
        Only the first name and age of each child is shared with {vendorName} for the booking.
        No other child information is stored or shared.
      </p>

      {/* Guardian name */}
      <div>
        <label htmlFor="guardian-name" className="block text-[12.5px] font-semibold text-ink-2">
          Your name (parent or guardian)
        </label>
        <input
          id="guardian-name"
          type="text"
          autoComplete="name"
          maxLength={100}
          value={guardianName}
          onChange={(e) => setGuardianName(e.target.value)}
          placeholder="Your full name"
          className="mt-1 w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink outline-none focus:border-gold-500 focus:bg-surface"
        />
      </div>

      {/* Children list */}
      <div>
        <p className="mb-2 text-[12.5px] font-semibold text-ink-2">
          Children ({children.length}/10)
        </p>
        <div className="space-y-2">
          {children.map((child, i) => (
            <div
              key={i}
              className="flex items-center gap-2 rounded-sm border border-line-2 bg-surface-2 p-2.5"
            >
              <input
                type="text"
                aria-label={`Child ${i + 1} first name`}
                maxLength={50}
                placeholder="First name"
                value={child.firstName}
                onChange={(e) => updateChild(i, "firstName", e.target.value)}
                className="min-w-0 flex-1 rounded-sm border border-line-2 bg-surface px-2.5 py-2 text-[13.5px] text-ink outline-none focus:border-gold-500"
              />
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor={`child-age-${i}`}
                  className="text-[11.5px] text-mut"
                >
                  Age
                </label>
                <select
                  id={`child-age-${i}`}
                  value={child.ageYears}
                  onChange={(e) => updateChild(i, "ageYears", Number(e.target.value))}
                  className="w-16 rounded-sm border border-line-2 bg-surface px-2 py-2 text-[13.5px] text-ink outline-none focus:border-gold-500"
                >
                  {Array.from({ length: 18 }, (_, n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              {children.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeChild(i)}
                  aria-label={`Remove child ${i + 1}`}
                  className="rounded p-1 text-mut hover:text-blush-d"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
        {children.length < 10 && (
          <button
            type="button"
            onClick={addChild}
            className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-leaf-700 hover:text-leaf-900"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add another child
          </button>
        )}
      </div>

      {/* Emergency contact */}
      <div>
        <p className="mb-1 text-[12.5px] font-semibold text-ink-2">Emergency contact</p>
        {emergencyContact?.name ? (
          <div className="flex items-center justify-between rounded-sm border border-leaf-200 bg-leaf-50 px-3 py-2.5">
            <div>
              <p className="text-[13.5px] font-semibold text-ink">{emergencyContact.name}</p>
              <p className="text-[12px] text-mut">{emergencyContact.phone}</p>
            </div>
            <button
              type="button"
              onClick={() => setEcOpen(true)}
              className="text-[12px] font-medium text-ink-2 hover:text-ink"
            >
              Edit
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEcOpen(true)}
            className="flex w-full items-center gap-3 rounded-sm border border-line-2 bg-surface-2 p-3.5 text-left"
          >
            <Phone className="size-4 shrink-0 text-ink-2" aria-hidden="true" />
            <span>
              <span className="block text-[13.5px] font-semibold text-ink">
                Add emergency contact
              </span>
              <span className="block text-[12px] text-mut">
                Name and phone number. Only shared with {vendorName}.
              </span>
            </span>
            <Plus className="ml-auto size-4 text-mut" aria-hidden="true" />
          </button>
        )}
      </div>

      <EmergencyContactDialog
        open={ecOpen}
        onOpenChange={setEcOpen}
        initial={emergencyContact}
        onSave={handleSaveEmergencyContact}
      />
    </div>
  );
}
