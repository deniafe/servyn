import type { MetadataRoute } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://servyn.net";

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
