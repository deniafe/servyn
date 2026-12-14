import { Suspense } from "react";
import { getDb } from "@servyn/db";
import { createVendorRepository } from "@servyn/domain-catalog";
import { requireRole } from "@/lib/auth";
import { StorefrontEditorForm } from "@/components/seller/StorefrontEditorForm";

async function StorefrontEditorContent() {
  const gate = await requireRole("seller", {
    returnTo: "/seller/storefront",
  });
  if (!gate.allowed) return null;

  const bundle = await createVendorRepository(getDb()).findSellerStorefrontByUserId(
    gate.session.identity.user.id as string,
  );
  if (!bundle) {
    return (
      <div className="rounded-[22px] border border-line bg-surface p-8 text-center shadow-soft">
        <h2 className="font-serif text-[21px] font-semibold text-ink">
          Seller capability not set up
        </h2>
        <p className="mx-auto mt-2 max-w-[42ch] text-[13.5px] text-mut">
          Finish seller onboarding first — your storefront is created with your
          seller account.
        </p>
      </div>
    );
  }

  const { vendor } = bundle;
  return (
    <StorefrontEditorForm
      storefrontSlug={vendor.slug}
      initialStorefrontName={vendor.businessName}
      initialDescription={vendor.description ?? ""}
      initialStorefront={{
        bannerImages: vendor.sellerStorefront.bannerImages,
        returnsPolicy: vendor.sellerStorefront.returnsPolicy ?? "",
        deliveryNote: vendor.sellerStorefront.deliveryNote ?? "",
        dispatchDays: vendor.sellerStorefront.dispatchDays,
      }}
    />
  );
}

export default function SellerStorefrontPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <span className="inline-block rounded-full border border-gold-300 bg-gold-100 px-3 py-1 text-[11.5px] font-bold text-butter-d">
          Storefront
        </span>
        <h1 className="mt-3 font-serif text-2xl font-semibold text-ink sm:text-3xl">
          Your public storefront
        </h1>
        <p className="mt-1 text-sm text-mut">
          This is what customers see at your seller page on the African Market.
        </p>
      </div>
      <div className="rounded-[22px] border border-line bg-surface p-6 shadow-soft sm:p-8">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface-2" />}>
          <StorefrontEditorContent />
        </Suspense>
      </div>
    </div>
  );
}
