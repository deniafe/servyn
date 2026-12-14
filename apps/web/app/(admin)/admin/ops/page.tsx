import "server-only";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { FileText, ShieldAlert, CreditCard } from "lucide-react";

export const metadata: Metadata = {
  title: "Ops playbooks — Admin",
  robots: { index: false, follow: false },
};

const PLAYBOOKS = [
  {
    slug: "complaints",
    title: "Complaints & Dispute Handling",
    description:
      "Triage, investigate, and resolve customer and vendor complaints, including safeguarding escalation.",
    icon: ShieldAlert,
    iconBg: "bg-blush",
    iconColor: "text-blush-d",
  },
  {
    slug: "moderation",
    title: "Listing & Content Moderation",
    description:
      "Review flagged listings, apply policy decisions, and handle repeat offenders.",
    icon: FileText,
    iconBg: "bg-butter",
    iconColor: "text-butter-d",
  },
  {
    slug: "payment-exceptions",
    title: "Payment Exception Handling",
    description:
      "Identify stuck payments, perform manual releases and refunds, and resolve Stripe webhook failures.",
    icon: CreditCard,
    iconBg: "bg-sky",
    iconColor: "text-sky-d",
  },
];

export default async function AdminOpsPage() {
  const gate = await requireAdminPermission("admin.ops.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Ops playbooks
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Step-by-step operational procedures for common admin scenarios.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {PLAYBOOKS.map((pb) => {
          const Icon = pb.icon;
          return (
            <Link
              key={pb.slug}
              href={`/admin/ops/${pb.slug}`}
              className="group rounded-lg border border-line bg-surface p-6 shadow-soft transition-all hover:border-line-2 hover:shadow-lift"
            >
              <div
                className={`mb-4 inline-flex size-10 items-center justify-center rounded-lg ${pb.iconBg}`}
              >
                <Icon className={`size-5 ${pb.iconColor}`} strokeWidth={1.75} />
              </div>
              <p className="font-serif text-[1.05rem] font-semibold text-ink group-hover:text-leaf-800">
                {pb.title}
              </p>
              <p className="mt-1.5 text-[13.5px] leading-[1.55] text-mut">
                {pb.description}
              </p>
              <p className="mt-4 text-[12.5px] font-semibold text-leaf-700 group-hover:text-leaf-900">
                Read playbook →
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
