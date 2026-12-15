"use client";

import * as React from "react";
import { useUser } from "@clerk/nextjs";
import { Flag } from "lucide-react";
import { SignInPromptDialog } from "@/components/auth/SignInPromptDialog";
import { ReportReviewDialog } from "@/components/review/ReportReviewDialog";

export function ProductReviewReportButton({ reviewId }: { reviewId: string }) {
  const { user } = useUser();
  const [reportOpen, setReportOpen] = React.useState(false);
  const [signInOpen, setSignInOpen] = React.useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!user) {
            setSignInOpen(true);
            return;
          }
          setReportOpen(true);
        }}
        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-mut transition-colors hover:text-ink"
      >
        <Flag className="size-3" aria-hidden="true" />
        <span>Report</span>
      </button>
      <ReportReviewDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        reviewId={reviewId}
      />
      <SignInPromptDialog
        open={signInOpen}
        onOpenChange={setSignInOpen}
      />
    </>
  );
}
