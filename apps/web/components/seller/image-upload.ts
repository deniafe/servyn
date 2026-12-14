"use client";

/**
 * U24: shared client-side image upload for product photos and storefront
 * banners. Requests a presigned PUT against the R2 public bucket and uploads
 * the bytes straight from the browser — image data never touches our servers.
 * Returns a degraded-mode failure when R2 is not configured so callers can
 * fall back to the manual HTTPS URL inputs.
 */

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export type UploadImageResult =
  | { ok: true; url: string; alt: string }
  | { ok: false; message: string };

export async function uploadListingImage(
  file: File,
  purpose: "product" | "storefront",
): Promise<UploadImageResult> {
  const fileExt = EXT_BY_TYPE[file.type];
  if (!fileExt) {
    return { ok: false, message: "Choose a JPEG, PNG or WebP image." };
  }
  if (file.size > 5 * 1024 * 1024) {
    return { ok: false, message: "Images must be 5 MB or smaller." };
  }
  try {
    const presignRes = await fetch("/api/v1/vendor/images/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose, contentType: file.type, fileExt }),
    });
    const presignJson = (await presignRes.json().catch(() => null)) as {
      ok?: boolean;
      data?: { uploadUrl: string; publicUrl: string };
      error?: { message?: string; code?: string };
    } | null;
    if (!presignRes.ok || !presignJson?.ok || !presignJson.data) {
      return {
        ok: false,
        message:
          presignJson?.error?.code === "R2_UNAVAILABLE"
            ? "Image upload isn't configured — paste an HTTPS image URL instead."
            : presignJson?.error?.message ?? "We couldn't start that upload. Try again.",
      };
    }
    const putRes = await fetch(presignJson.data.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });
    if (!putRes.ok) {
      return { ok: false, message: "The upload failed — please try again." };
    }
    return {
      ok: true,
      url: presignJson.data.publicUrl,
      alt: file.name.replace(/\.[^.]+$/, "").slice(0, 120),
    };
  } catch {
    return { ok: false, message: "Network error during upload — please try again." };
  }
}
