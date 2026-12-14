import "server-only";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { SITE_URL } from "@/lib/seo/metadata";
import { AdminRecruitmentClient } from "@/components/admin/recruitment/AdminRecruitmentClient";
import type {
  CategoryMixItem,
  InvitationRow,
  SellerOnboardingMode,
  VendorTargetStats,
} from "@/components/admin/recruitment/AdminRecruitmentClient";

export const metadata: Metadata = {
  title: "Vendor recruitment — Admin",
  robots: { index: false, follow: false },
};

// Category tint pairs (matches category index page pattern)
const CATEGORY_TINTS: Record<string, string> = {
  "hair-and-beauty": "bg-peach text-peach-d",
  "afro-hair": "bg-peach text-peach-d",
  braiding: "bg-blush text-blush-d",
  barbershop: "bg-sky text-sky-d",
  nails: "bg-lav text-lav-d",
  skincare: "bg-butter text-butter-d",
  makeup: "bg-rose text-rose-d",
  wellness: "bg-mint text-mint-d",
  photography: "bg-sage text-sage-d",
  events: "bg-gold-100 text-butter-d",
  catering: "bg-peach text-peach-d",
  music: "bg-sky text-sky-d",
  fitness: "bg-mint text-mint-d",
};

function getCategoryTint(slug: string): string {
  for (const [key, tint] of Object.entries(CATEGORY_TINTS)) {
    if (slug.includes(key)) return tint;
  }
  const tints = [
    "bg-peach text-peach-d",
    "bg-blush text-blush-d",
    "bg-mint text-mint-d",
    "bg-sky text-sky-d",
    "bg-lav text-lav-d",
    "bg-butter text-butter-d",
    "bg-rose text-rose-d",
    "bg-sage text-sage-d",
  ];
  let hash = 0;
  for (let i = 0; i < slug.length; i++) hash = (hash * 31 + slug.charCodeAt(i)) | 0;
  return tints[Math.abs(hash) % tints.length] ?? "bg-surface-2 text-mut";
}

export default async function AdminRecruitmentPage() {
  const gate = await requireAdminPermission("admin.recruitment.manage");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const adminRepo = createAdminRepository(getDb());
  const siteUrl = process.env["NEXT_PUBLIC_APP_URL"]?.trim() || SITE_URL;

  const [vendorStats, categoryRows, invitationsResult, feeConfig] = await Promise.all([
    adminRepo.getRecruitmentVendorStats().catch((): VendorTargetStats => ({
      total: 0,
      verified: 0,
      active: 0,
    })),
    adminRepo.getRecruitmentCategoryMix().catch(() => []),
    adminRepo.listVendorInvitations(100).catch(() => ({ items: [], total: 0 })),
    adminRepo.getFeeConfig().catch(() => null),
  ]);

  const categoryMix: CategoryMixItem[] = categoryRows.map((r) => ({
    id: r.id,
    name: r.name,
    colorClass: getCategoryTint(r.slug),
    total: r.total,
    active: r.active,
  }));

  const invitations: InvitationRow[] = invitationsResult.items.map((r) => ({
    id: r.id,
    note: r.note,
    status: r.status,
    url: `${siteUrl}/sign-up?intent=vendor&invite=${encodeURIComponent(r.token)}`,
    expiresAt: r.expiresAt instanceof Date ? r.expiresAt.toISOString() : String(r.expiresAt),
    claimedVendorName: r.claimedVendorName,
  }));

  const sellerOnboardingMode: SellerOnboardingMode = feeConfig?.sellerOnboardingMode ?? "open";

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Vendor recruitment
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Track the Manchester launch cohort, generate invitation links, and monitor early-adopter progress.
        </p>
      </div>

      <AdminRecruitmentClient
        vendors={vendorStats}
        categoryMix={categoryMix}
        invitations={invitations}
        invitationTotal={invitationsResult.total}
        sellerOnboardingMode={sellerOnboardingMode}
      />
    </div>
  );
}
