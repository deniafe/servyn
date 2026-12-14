import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/metadata";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/api",
          "/book",
          "/bookings",
          "/quotes",
          "/disputes",
          "/dashboard",
          "/notifications",
          "/vendor",
          "/seller",
          "/account",
          "/messages",
          "/onboarding",
          "/admin-login",
          "/admin-invite",
          "/suspended",
          "/saved",
          "/unsubscribe",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
