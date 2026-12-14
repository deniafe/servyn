import Link from "next/link";
import { ShieldAlert } from "lucide-react";

interface Props {
  title?: string;
  message?: string;
}

export function AdminForbiddenCard({
  title = "403 — Insufficient permissions",
  message = "Your current admin role does not have permission to view this section. Contact a Super Admin if you need access.",
}: Props) {
  return (
    <div className="mx-auto max-w-[540px] py-12">
      <section className="rounded-lg border border-line bg-surface p-8 text-center shadow-soft">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-blush text-blush-d">
          <ShieldAlert className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-serif text-2xl font-semibold text-ink">{title}</h1>
        <p className="mt-2 text-sm text-mut">{message}</p>
        <Link
          href="/admin"
          className="mt-6 inline-flex items-center justify-center rounded-full bg-leaf-800 px-5 py-2.5 text-sm font-semibold text-cream hover:bg-leaf-700"
        >
          Back to Admin Dashboard
        </Link>
      </section>
    </div>
  );
}
