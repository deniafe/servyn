"use client";

import * as React from "react";
import { CheckCircle2, Clock, XCircle, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { VerificationKindCard } from "./VerificationKindCard";
import type {
  VerificationDto,
  VerificationKindDto,
  VerificationListResponse,
} from "@servyn/shared";

interface VerificationPageClientProps {
  initialData: VerificationListResponse;
}

const KIND_LABELS: Record<VerificationKindDto, { label: string; description: string }> = {
  identity: {
    label: "Government-issued photo ID",
    description:
      "Passport, UK driving licence, or national identity card. Must be current and show your full name.",
  },
  business: {
    label: "Proof of business",
    description:
      "Companies House registration letter, UTR confirmation, VAT certificate, or sole-trader registration document.",
  },
  dbs: {
    label: "DBS certificate",
    description:
      "Enhanced DBS certificate dated within the last 3 years. Required for childcare and care services.",
  },
  qualification: {
    label: "Professional qualification",
    description:
      "Relevant qualification certificate (e.g. childcare Level 3, first aid). Must show your name and issuer.",
  },
  reference: {
    label: "Professional reference",
    description:
      "Written reference from a previous employer or professional contact relevant to your service category.",
  },
  insurance: {
    label: "Public liability insurance",
    description:
      "Current public liability insurance certificate covering childcare or in-person services.",
  },
};

function ComplianceBanner({
  status,
}: {
  status: "unverified" | "pending" | "verified" | "rejected";
}) {
  if (status === "verified") {
    return (
      <div className="rounded-lg border border-leaf-200 bg-leaf-50 p-4 flex items-center gap-3">
        <CheckCircle2 className="size-5 shrink-0 text-leaf-600" aria-hidden="true" />
        <p className="text-[13.5px] font-medium text-leaf-700">
          Your documents are verified. You can publish listings.
        </p>
      </div>
    );
  }
  if (status === "pending") {
    return (
      <div className="rounded-lg border border-gold-300 bg-gold-50 p-4 flex items-center gap-3">
        <Clock className="size-5 shrink-0 text-gold-600" aria-hidden="true" />
        <p className="text-[13.5px] font-medium text-butter-d">
          Your documents are under review. You can upload additional documents while we verify
          your submission.
        </p>
      </div>
    );
  }
  if (status === "rejected") {
    return (
      <div className="rounded-lg border border-line bg-blush p-4 flex items-center gap-3">
        <XCircle className="size-5 shrink-0 text-blush-d" aria-hidden="true" />
        <p className="text-[13.5px] font-medium text-blush-d">
          One or more documents were rejected. Please re-upload the highlighted documents.
        </p>
      </div>
    );
  }
  // unverified
  return (
    <div className="rounded-lg border border-gold-300 bg-gold-50 p-4 flex items-center gap-3">
      <AlertTriangle className="size-5 shrink-0 text-gold-600" aria-hidden="true" />
      <p className="text-[13.5px] font-medium text-butter-d">
        Upload your identity and business documents to publish listings.
      </p>
    </div>
  );
}

export function VerificationPageClient({ initialData }: VerificationPageClientProps) {
  const [data, setData] = React.useState<VerificationListResponse>(initialData);
  const [uploadingKind, setUploadingKind] = React.useState<VerificationKindDto | null>(null);

  function getVerification(kind: VerificationKindDto): VerificationDto | null {
    return data.verifications.find((v) => v.kind === kind) ?? null;
  }

  async function refetch() {
    try {
      const res = await fetch("/api/v1/vendor/verifications");
      const json = (await res.json()) as { ok: boolean; data?: VerificationListResponse };
      if (json.ok && json.data) {
        setData(json.data);
      }
    } catch {
      // Silently fail — UI reflects last known state
    }
  }

  async function handleUpload(
    kind: VerificationKindDto,
    file: File,
    metadata: { expiresOn?: string; contentType: string },
  ) {
    setUploadingKind(kind);
    try {
      // Step 1: Create verification row + get presigned upload URL
      const createRes = await fetch("/api/v1/vendor/verifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          expiresOn: metadata.expiresOn ?? null,
          contentType: metadata.contentType,
        }),
      });

      const createJson = (await createRes.json()) as {
        ok: boolean;
        data?: { uploadUrl: string; objectKey: string };
        error?: { message: string };
      };

      if (!createJson.ok || !createJson.data) {
        throw new Error(createJson.error?.message ?? "Failed to initialise upload");
      }

      const { uploadUrl } = createJson.data;

      // Step 2: PUT file directly to R2
      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": metadata.contentType },
        body: file,
      });

      if (!putRes.ok) {
        throw new Error("Document upload to storage failed");
      }

      toast.success("Document uploaded — under review");
      await refetch();
    } finally {
      setUploadingKind(null);
    }
  }

  const requiredKinds = data.requiredKinds;
  const optionalKinds = (
    ["dbs", "qualification", "reference", "insurance"] as VerificationKindDto[]
  ).filter((k) => !requiredKinds.includes(k));

  return (
    <div className="max-w-[720px] mx-auto space-y-6">
      <ComplianceBanner status={data.rolledUpStatus} />

      {/* Required documents */}
      <div className="space-y-3">
        <h2 className="font-serif text-[1.1rem] font-semibold text-ink">Required documents</h2>
        {requiredKinds.map((kind) => (
          <VerificationKindCard
            key={kind}
            kind={kind}
            label={KIND_LABELS[kind].label}
            description={KIND_LABELS[kind].description}
            verification={getVerification(kind)}
            required={true}
            onUpload={handleUpload}
            uploading={uploadingKind === kind}
          />
        ))}
      </div>

      {/* Optional documents */}
      {optionalKinds.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-serif text-[1.1rem] font-semibold text-ink">Optional documents</h2>
          <p className="text-[13px] text-mut">
            Required for childcare and regulated care services.
          </p>
          {optionalKinds.map((kind) => (
            <VerificationKindCard
              key={kind}
              kind={kind}
              label={KIND_LABELS[kind].label}
              description={KIND_LABELS[kind].description}
              verification={getVerification(kind)}
              required={false}
              onUpload={handleUpload}
              uploading={uploadingKind === kind}
            />
          ))}
        </div>
      )}

      <p className="text-[12px] text-mut">
        Servyn verifies that documents are valid identity and business evidence. Servyn does not
        certify suitability for any service. Documents are stored securely in a private bucket
        and only accessible to authorised reviewers.
      </p>
    </div>
  );
}
