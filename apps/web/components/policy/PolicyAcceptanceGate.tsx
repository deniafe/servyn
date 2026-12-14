"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { PolicyAcceptanceDialog } from "./PolicyAcceptanceDialog";

export interface PolicyAcceptanceGateProps {
  policyVersionId: string;
  versionLabel: string;
  effectiveFrom: string; // ISO string
}

/**
 * PolicyAcceptanceGate (U31)
 * Thin client boundary rendered by authenticated shell layouts when the user
 * has not yet accepted the latest policy version that requires re-acceptance.
 * On acceptance, refreshes the server component tree so the layout no longer
 * renders this gate.
 */
export function PolicyAcceptanceGate({
  policyVersionId,
  versionLabel,
  effectiveFrom,
}: PolicyAcceptanceGateProps) {
  const router = useRouter();

  function handleAccepted() {
    router.refresh();
  }

  return (
    <PolicyAcceptanceDialog
      policyVersionId={policyVersionId}
      versionLabel={versionLabel}
      effectiveFrom={effectiveFrom}
      onAccepted={handleAccepted}
    />
  );
}
