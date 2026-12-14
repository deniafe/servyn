import { NextResponse } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isProtectedRoute = createRouteMatcher([
  "/dashboard(.*)",
  "/book(.*)",
  "/bookings(.*)",
  "/quotes(.*)",
  "/disputes(.*)",
  "/saved(.*)",
  "/notifications(.*)",
  "/report(.*)",
  "/vendor(.*)",
  "/seller(.*)",
  "/account(.*)",
  "/onboarding(.*)",
  "/admin(/.*)?",
  "/api/v1/(.*)",
]);

// Admin console pages use their own sign-in URL (/admin-login), separate from the public one.
const isAdminPageRoute = createRouteMatcher(["/admin(/.*)?"]);

export default clerkMiddleware(async (auth, req) => {
  if (
    req.method === "GET" &&
    (req.nextUrl.pathname === "/api/v1/marketplace/listings" ||
      req.nextUrl.pathname === "/api/v1/marketplace/state" ||
      req.nextUrl.pathname === "/api/v1/categories" ||
      req.nextUrl.pathname === "/api/v1/locations" ||
      req.nextUrl.pathname === "/api/v1/services/search" ||
      req.nextUrl.pathname.startsWith("/api/v1/vendors/") ||
      /^\/api\/v1\/services\/[^/]+\/slots$/.test(req.nextUrl.pathname) ||
      /^\/api\/v1\/products\/[^/]+\/reviews$/.test(req.nextUrl.pathname))
  ) {
    return;
  }
  if (
    req.method === "POST" &&
    (req.nextUrl.pathname === "/api/v1/ai-match" ||
      req.nextUrl.pathname === "/api/v1/ai-match/feedback")
  ) {
    return;
  }
  if (
    req.method === "POST" &&
    req.nextUrl.pathname === "/api/webhooks/stripe"
  ) {
    return;
  }
  // U17: legacy endpoint returns 410 Gone — no auth required to receive the tombstone response
  if (req.nextUrl.pathname === "/api/v1/marketplace/reviews") {
    return;
  }
  if (isAdminPageRoute(req)) {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.redirect(new URL("/admin-login", req.url));
    }
    return;
  }
  if (!isProtectedRoute(req)) return;

  await auth.protect();
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
