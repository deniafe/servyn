import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Clock, XCircle } from "lucide-react";

interface VerificationStatusBannerProps {
  verificationStatus: "unverified" | "pending" | "verified" | "rejected";
}

export function VerificationStatusBanner({ verificationStatus }: VerificationStatusBannerProps) {
  if (verificationStatus === "verified") return null;

  if (verificationStatus === "pending") {
    return (
      <div className="rounded-lg border border-gold-300 bg-gold-50 p-4 shadow-soft flex items-center gap-3">
        <Clock className="size-5 shrink-0 text-gold-600" aria-hidden="true" />
        <p className="text-[13.5px] font-medium text-butter-d flex-1">
          Your documents are under review. We&apos;ll email you once verified.
        </p>
      </div>
    );
  }

  if (verificationStatus === "rejected") {
    return (
      <div className="rounded-lg border border-gold-300 bg-gold-50 p-4 shadow-soft flex items-center gap-3">
        <XCircle className="size-5 shrink-0 text-blush-d" aria-hidden="true" />
        <p className="text-[13.5px] font-medium text-blush-d flex-1">
          Documents rejected — please re-upload required documents.
        </p>
        <Link
          href="/vendor/verification"
          className="shrink-0 inline-flex items-center rounded-full bg-leaf-800 px-4 py-2 text-[13px] font-semibold text-cream hover:bg-leaf-700"
        >
          Fix documents
        </Link>
      </div>
    );
  }

  // unverified
  return (
    <div className="rounded-lg border border-gold-300 bg-gold-50 p-4 shadow-soft flex items-center gap-3">
      <AlertTriangle className="size-5 shrink-0 text-gold-600" aria-hidden="true" />
      <p className="text-[13.5px] font-medium text-butter-d flex-1">
        Upload your documents to publish listings.
      </p>
      <Link
        href="/vendor/verification"
        className="shrink-0 inline-flex items-center rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold"
      >
        Get verified
      </Link>
    </div>
  );
}
