"use client";

import * as React from "react";
import {
  CheckCircle2,
  Clock,
  FileText,
  Upload,
  XCircle,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { VerificationDto, VerificationKindDto } from "@servyn/shared";

export interface VerificationKindCardProps {
  kind: VerificationKindDto;
  label: string;
  description: string;
  verification: VerificationDto | null;
  required: boolean;
  onUpload: (
    kind: VerificationKindDto,
    file: File,
    metadata: { expiresOn?: string; contentType: string },
  ) => Promise<void>;
  uploading: boolean;
}

const KIND_ICON_TILE: Record<VerificationKindDto, string> = {
  identity: "bg-sky text-sky-d",
  business: "bg-sage text-sage-d",
  dbs: "bg-mint text-mint-d",
  qualification: "bg-lav text-lav-d",
  reference: "bg-peach text-peach-d",
  insurance: "bg-butter text-butter-d",
};

const EXPIRY_KINDS: VerificationKindDto[] = ["dbs", "qualification", "reference", "insurance"];

function StatePill({ state }: { state: VerificationDto["state"] | null }) {
  if (!state || state === "unverified") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-0.5 text-[11.5px] font-semibold text-mut">
        Not uploaded
      </span>
    );
  }
  if (state === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-butter px-2.5 py-0.5 text-[11.5px] font-semibold text-butter-d">
        <Clock className="size-3" aria-hidden="true" />
        Under review
      </span>
    );
  }
  if (state === "verified") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-0.5 text-[11.5px] font-semibold text-mint-d">
        <CheckCircle2 className="size-3" aria-hidden="true" />
        Verified
      </span>
    );
  }
  if (state === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blush px-2.5 py-0.5 text-[11.5px] font-semibold text-blush-d">
        <XCircle className="size-3" aria-hidden="true" />
        Rejected — re-upload required
      </span>
    );
  }
  if (state === "expired") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blush px-2.5 py-0.5 text-[11.5px] font-semibold text-blush-d">
        <AlertTriangle className="size-3" aria-hidden="true" />
        Expired
      </span>
    );
  }
  return null;
}

export function VerificationKindCard({
  kind,
  label,
  description,
  verification,
  required,
  onUpload,
  uploading,
}: VerificationKindCardProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [expiresOn, setExpiresOn] = React.useState("");
  const [inlineError, setInlineError] = React.useState<string | null>(null);

  const needsExpiry = EXPIRY_KINDS.includes(kind);
  const hasUploaded = verification && verification.objectKey;
  const buttonLabel = hasUploaded ? "Replace document" : "Upload document";

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setInlineError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setInlineError("File must be under 10 MB");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  }

  async function handleSubmit() {
    if (!selectedFile) return;
    setInlineError(null);

    const contentType = selectedFile.type || "application/pdf";
    const validTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!validTypes.includes(contentType)) {
      setInlineError("Unsupported file type. Please upload a JPEG, PNG, WebP, or PDF.");
      return;
    }

    try {
      await onUpload(kind, selectedFile, {
        expiresOn: needsExpiry && expiresOn ? expiresOn : undefined,
        contentType,
      });
      setSelectedFile(null);
      setExpiresOn("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch {
      setInlineError("Upload failed. Please try again.");
    }
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
      <div className="flex items-start gap-4">
        {/* Icon tile */}
        <div
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-[12px]",
            KIND_ICON_TILE[kind],
          )}
          aria-hidden="true"
        >
          <FileText className="size-5" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <p className="font-serif text-[1rem] font-semibold text-ink">{label}</p>
            {required && (
              <span className="rounded-full bg-gold-100 px-2 py-0.5 text-[10.5px] font-semibold text-butter-d">
                Required
              </span>
            )}
          </div>
          <p className="text-[13px] text-mut mb-3">{description}</p>

          <StatePill state={verification?.state ?? null} />

          {verification?.expiresOn && (
            <p className="mt-1 text-[12px] text-mut">
              Expires:{" "}
              {new Date(verification.expiresOn).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          )}

          {/* Upload area */}
          <div className="mt-4 space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              id={`file-${kind}`}
              onChange={handleFileChange}
              disabled={uploading}
            />

            {needsExpiry && (
              <div className="flex flex-col gap-1">
                <label
                  htmlFor={`expiry-${kind}`}
                  className="text-[12px] font-medium text-ink-2"
                >
                  Document expiry date
                </label>
                <input
                  id={`expiry-${kind}`}
                  type="date"
                  value={expiresOn}
                  onChange={(e) => setExpiresOn(e.target.value)}
                  className="w-48 rounded-md border border-line-2 bg-surface-2 px-3 py-1.5 text-[13px] text-ink focus:border-gold-500 focus:outline-none"
                  disabled={uploading}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor={`file-${kind}`}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-2 rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-semibold text-ink-2 transition-colors",
                  "hover:border-gold-500",
                  uploading && "cursor-not-allowed opacity-60",
                )}
              >
                <Upload className="size-3.5" aria-hidden="true" />
                {buttonLabel}
              </label>

              {selectedFile && (
                <>
                  <span className="text-[12px] text-mut truncate max-w-[180px]">
                    {selectedFile.name}
                  </span>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={uploading}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full bg-leaf-800 px-4 py-2 text-[13px] font-semibold text-cream transition-colors hover:bg-leaf-700",
                      uploading && "cursor-not-allowed opacity-60",
                    )}
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                        Uploading…
                      </>
                    ) : (
                      "Submit document"
                    )}
                  </button>
                </>
              )}
            </div>

            {inlineError && (
              <p className="rounded-md bg-blush px-3 py-2 text-xs font-semibold text-blush-d">
                {inlineError}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
