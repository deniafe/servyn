import type { ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { MessageSquare, ShoppingBag } from "lucide-react";
import { AuthenticatedShellHeader } from "@/components/auth/AuthenticatedShellHeader";
import { DashboardShellSkeleton } from "@/components/auth/DashboardShellSkeleton";
import { PolicyAcceptanceGate } from "@/components/policy/PolicyAcceptanceGate";
import { requireRole } from "@/lib/auth";
import { getPendingPolicyForSession } from "@/lib/pending-policy";

async function SellerGate({ children }: { children: ReactNode }) {
  const gate = await requireRole("seller", { returnTo: "/seller" });
  if (!gate.allowed) return null;

  const pendingPolicy = await getPendingPolicyForSession(gate.session);

  return (
    <div data-shell="seller" className="min-h-screen bg-cream">
      <AuthenticatedShellHeader
        roles={gate.session.identity.roles}
        activeRole="seller"
      />
      {pendingPolicy && (
        <PolicyAcceptanceGate
          policyVersionId={pendingPolicy.id}
          versionLabel={pendingPolicy.version}
          effectiveFrom={pendingPolicy.effectiveFrom}
        />
      )}
      <div className="mx-auto max-w-[1240px] px-6 py-10 max-[720px]:px-4">
        <div className="flex gap-6 max-[900px]:flex-col">
          {/* Sidebar nav */}
          <aside className="w-52 shrink-0 max-[900px]:w-full">
            <nav aria-label="Seller navigation">
              <ul className="flex flex-col gap-1 max-[900px]:flex-row max-[900px]:flex-wrap">
                {[
                  { href: "/seller", label: "Dashboard", icon: null, soon: false },
                  { href: "/seller/orders", label: "Orders", icon: "orders" as const, soon: false },
                  { href: "/seller/products", label: "My products", icon: null, soon: false },
                  { href: "/seller/enquiries", label: "Enquiries", icon: "enquiries" as const, soon: false },
                  { href: "/seller/messages", label: "Messages", icon: null, soon: false },
                  { href: "/seller/storefront", label: "Storefront", icon: null, soon: false },
                  { href: "/seller/products/new", label: "+ New product", icon: null, soon: false },
                  { href: "/seller/products#payouts", label: "Payouts", icon: null, soon: true },
                ].map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-semibold text-ink-2 transition-colors hover:bg-leaf-50 hover:text-ink"
                    >
                      <span className="flex items-center gap-2">
                        {item.icon === "enquiries" && (
                          <MessageSquare className="size-4 text-mut" aria-hidden="true" />
                        )}
                        {item.icon === "orders" && (
                          <ShoppingBag className="size-4 text-mut" aria-hidden="true" />
                        )}
                        {item.label}
                      </span>
                      {item.soon && (
                        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-mut">
                          Soon
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>
    </div>
  );
}

export default function SellerLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <SellerGate>{children}</SellerGate>
    </Suspense>
  );
}
