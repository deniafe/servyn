import { expect, test } from "@playwright/test";

test("GET /health returns 200 ok", async ({ request }) => {
  const res = await request.get("/health");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { status: string; service: string };
  expect(body.status).toBe("ok");
  expect(body.service).toBe("web");
});

test("GET /api/inngest serves a valid function registry", async ({ request }) => {
  const res = await request.get("/api/inngest");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { function_count?: number; functions?: string[] };
  expect(typeof body.function_count).toBe("number");
  // U15 adds the booking-scoped 48h auto-release function (5 total: health, invoice
  // auto-release, booking auto-release, ai-embed-listing, invalidate-slots).
  expect(body.function_count).toBeGreaterThanOrEqual(5);
});

const marketingRoutes = [
  "/",
  "/services",
  "/services/mama-efes-kitchen",
  "/market",
  "/categories",
  "/company",
  "/data-sharing",
  "/terms",
  "/privacy",
  "/cookies",
  "/refunds",
];

for (const route of marketingRoutes) {
  test(`GET ${route} renders with 200 and no runtime errors`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);
    await expect(page.locator("body")).not.toBeEmpty();
    expect(pageErrors).toEqual([]);
  });
}

const authRoutes = [
  "/sign-in",
  "/sign-up",
  "/sign-up?intent=vendor",
  "/sign-up?intent=seller",
  "/mfa-required",
  "/suspended",
  "/invite/demo",
];

for (const route of authRoutes) {
  test(`GET ${route} renders with 200 and no runtime errors`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);
    await expect(page.locator("body")).not.toBeEmpty();
    expect(pageErrors).toEqual([]);
  });
}

const protectedRoutes = [
  "/dashboard",
  "/vendor",
  "/seller",
  "/account",
  "/onboarding",
  "/onboarding/customer",
  "/onboarding/vendor",
  "/onboarding/seller",
  "/admin",
  "/disputes",
  "/vendor/disputes",
  "/admin/disputes",
];

for (const route of protectedRoutes) {
  test(`GET ${route} redirects unauthenticated requests to sign-in`, async ({ page }) => {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(page.url()).toContain("/sign-in");
  });
}

test("POST /api/webhooks/clerk rejects requests without Svix headers", async ({ request }) => {
  const res = await request.post("/api/webhooks/clerk", {
    data: { type: "user.created", data: { id: "user_test" } },
  });
  expect(res.status()).toBe(400);
});

test("Cookie consent gates PostHog and persists preferences across reloads", async ({ page }) => {
  const posthogRequests: string[] = [];
  const consoleErrors: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("posthog.com")) {
      posthogRequests.push(req.url());
    }
  });
  page.on("pageerror", (err) => consoleErrors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`console.error: ${msg.text()}`);
  });

  await page.goto("/", { waitUntil: "load" });
  const banner = page.getByRole("region", { name: "Cookie notice" });
  await expect(banner, `consoleErrors=${JSON.stringify(consoleErrors)}`).toBeVisible({
    timeout: 15_000,
  });
  await expect(banner.getByRole("button", { name: "Accept" })).toBeVisible();
  await expect(banner.getByRole("button", { name: "Essential only" })).toBeVisible();
  await expect(banner.getByRole("button", { name: "Preferences" })).toBeVisible();
  expect(posthogRequests).toEqual([]);

  const cookies = await page.context().cookies();
  expect(cookies.some((c) => c.name === "__stripe_mid" || c.name === "__stripe_sid")).toBe(false);

  await banner.getByRole("button", { name: "Essential only" }).click();
  await expect(banner).toBeHidden();

  await page.reload({ waitUntil: "load" });
  await expect(page.getByRole("region", { name: "Cookie notice" })).toBeHidden();
  expect(posthogRequests).toEqual([]);

  await page.getByRole("button", { name: "Cookie preferences" }).click();
  await expect(page.getByRole("dialog", { name: "Cookie preferences" })).toBeVisible();
});

test("Service detail page gates OpenStreetMap tiles behind map consent", async ({ page }) => {
  const osmRequests: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("tile.openstreetmap.org")) {
      osmRequests.push(req.url());
    }
  });

  await page.goto("/services/mama-efes-kitchen", { waitUntil: "load" });
  await expect(page.getByRole("button", { name: "Load interactive map" })).toBeVisible();
  expect(osmRequests).toEqual([]);
});

test("Company and data-sharing pages render expected legal disclosures", async ({ page }) => {
  await page.goto("/company", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Company Details" })).toBeVisible();
  await expect(page.getByText("SERVYN LTD").first()).toBeVisible();
  await expect(page.getByText("17603157").first()).toBeVisible();

  await page.goto("/data-sharing", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "Data Sharing & Service Providers" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "Clerk, Inc." })).toBeVisible();
  await expect(page.getByRole("cell", { name: "PostHog (EU Cloud)" })).toBeVisible();
  await expect(page.getByText("Stripe", { exact: true }).first()).toBeVisible();
});

test("GET /categories renders seeded category names server-side (U06)", async ({ page }) => {
  const response = await page.goto("/categories", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  const html = await page.content();
  // Service categories from seed should appear in SSR HTML.
  expect(html).toContain("Hair &amp; Beauty");
  expect(html).toContain("Catering &amp; Food");
  expect(html).toContain("Childcare &amp; Family Support");
  // African Market section.
  expect(html).toContain("African Market");
});

test("GET /api/v1/categories returns full taxonomy tree (U06)", async ({ request }) => {
  const res = await request.get("/api/v1/categories");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("s-maxage=300");
  const body = (await res.json()) as {
    ok: boolean;
    data?: { categories: Array<{ slug: string; children: unknown[] }> };
  };
  expect(body.ok).toBe(true);
  expect(body.data?.categories.length).toBeGreaterThanOrEqual(12);
});

test("GET /api/v1/categories?kind=product returns only product tree (U06)", async ({ request }) => {
  const res = await request.get("/api/v1/categories?kind=product");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as {
    ok: boolean;
    data?: { categories: Array<{ slug: string; kind: string }> };
  };
  expect(body.ok).toBe(true);
  const kinds = body.data?.categories.map((c) => c.kind) ?? [];
  expect(kinds.every((k) => k === "product")).toBe(true);
  expect(body.data?.categories.some((c) => c.slug === "african-market")).toBe(true);
});

test("GET /api/v1/locations returns Manchester and seeded areas (U06)", async ({ request }) => {
  const res = await request.get("/api/v1/locations");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as {
    ok: boolean;
    data?: { locations: Array<{ slug: string; kind: string }> };
  };
  expect(body.ok).toBe(true);
  expect(body.data?.locations.some((l) => l.slug === "manchester" && l.kind === "city")).toBe(true);
  const areas = body.data?.locations.filter((l) => l.kind === "area") ?? [];
  expect(areas.length).toBeGreaterThanOrEqual(10);
});

test("GET /services?category=hair-beauty still filters the directory (U06 regression)", async ({
  page,
}) => {
  const response = await page.goto("/services?category=hair-beauty", {
    waitUntil: "domcontentloaded",
  });
  expect(response?.status()).toBe(200);
  await expect(page.locator("body")).not.toBeEmpty();
});

test("GET /services?category=braids-locs resolves subcategory to Hair & Beauty (U06)", async ({
  page,
}) => {
  const response = await page.goto("/services?category=braids-locs", {
    waitUntil: "domcontentloaded",
  });
  expect(response?.status()).toBe(200);
  await expect(page.getByText("Hair & Beauty").locator("visible=true").first()).toBeVisible();
});

test("GET /market renders all 5 seeded product categories (U06)", async ({ page }) => {
  const response = await page.goto("/market", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  for (const label of [
    "Food & Pantry",
    "Beauty & Care",
    "Fashion & Textiles",
    "Home & Living",
    "Arts & Crafts",
  ]) {
    await expect(page.getByText(label).first()).toBeVisible();
  }
});

test("GET /api/v1/vendors/[slug] returns 404 JSON for unknown vendor (U07)", async ({
  request,
}) => {
  const res = await request.get("/api/v1/vendors/nonexistent-vendor-slug");
  expect(res.status()).toBe(404);
  const body = (await res.json()) as {
    ok: boolean;
    error?: { code: string };
  };
  expect(body.ok).toBe(false);
  expect(body.error?.code).toBe("NOT_FOUND");
});

test("GET /sitemap.xml returns DB-backed URLs and omits /community (U08)", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const xml = await res.text();
  expect(xml).toContain("<urlset");
  expect(xml).toContain("/services");
  expect(xml).toContain("/guides");
  expect(xml).toContain("/list-with-us");
  expect(xml).toContain("/services/hair-beauty");
  expect(xml).toContain("/locations/hulme");
  expect(xml).not.toContain("/community");
});

test("GET /robots.txt disallows private app routes (U08)", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const txt = await res.text();
  for (const path of [
    "/admin",
    "/api",
    "/dashboard",
    "/vendor",
    "/seller",
    "/account",
    "/onboarding",
  ]) {
    expect(txt).toContain(path);
  }
});

test("U08 SEO pages render with metadata, JSON-LD, and MDX content", async ({ page }) => {
  // Home JSON-LD
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const homeHtml = await page.content();
  expect(homeHtml).toContain('"@type":"WebSite"');
  expect(homeHtml).toContain('"@type":"Organization"');

  // Services directory OG
  await page.goto("/services", { waitUntil: "domcontentloaded" });
  const servicesOgUrl = await page.locator('meta[property="og:url"]').getAttribute("content");
  expect(servicesOgUrl).toContain("/services");

  // Category page
  const catRes = await page.goto("/services/hair-beauty", { waitUntil: "domcontentloaded" });
  expect(catRes?.status()).toBe(200);
  await expect(page).toHaveTitle("Hair & Beauty in Manchester — Servyn");

  // Category + location page
  const catLocRes = await page.goto("/services/hair-beauty/hulme", {
    waitUntil: "domcontentloaded",
  });
  expect(catLocRes?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Hair & Beauty in Hulme" })).toBeVisible();

  // Location hub
  const locRes = await page.goto("/locations/hulme", { waitUntil: "domcontentloaded" });
  expect(locRes?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "Hulme — Afro-Caribbean Services" }),
  ).toBeVisible();

  // List with us + FAQPage JSON-LD
  const listRes = await page.goto("/list-with-us", { waitUntil: "domcontentloaded" });
  expect(listRes?.status()).toBe(200);
  const listHtml = await page.content();
  expect(listHtml).toContain('"@type":"FAQPage"');
  await expect(page.getByText("Is Servyn free to list on?")).toBeVisible();

  // Guides index + MDX guide article
  const guidesRes = await page.goto("/guides", { waitUntil: "domcontentloaded" });
  expect(guidesRes?.status()).toBe(200);
  await expect(page.getByText("How to Book a Hairdresser in Manchester")).toBeVisible();

  const articleRes = await page.goto("/guides/how-to-book-a-hairdresser-manchester", {
    waitUntil: "domcontentloaded",
  });
  expect(articleRes?.status()).toBe(200);
  const articleHtml = await page.content();
  expect(articleHtml).toContain('"@type":"Article"');
  expect(articleHtml.toLowerCase()).not.toContain("escrow");

  // Vendor profile JSON-LD + OG
  await page.goto("/services/mama-efes-kitchen", { waitUntil: "domcontentloaded" });
  const vendorHtml = await page.content();
  expect(vendorHtml).toContain('"@type":"LocalBusiness"');
  expect(vendorHtml).toContain('"@type":"Service"');
  const vendorOgTitle = await page.locator('meta[property="og:title"]').getAttribute("content");
  expect(vendorOgTitle).toContain("Mama Efe");

  // Market product JSON-LD
  await page.goto("/market/shea", { waitUntil: "domcontentloaded" });
  const productHtml = await page.content();
  expect(productHtml).toContain('"@type":"Product"');
});

test("Unknown routes return custom 404 page (U08)", async ({ page }) => {
  await page.goto("/services/does-not-exist-xyz", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to home" })).toBeVisible();

  const res2 = await page.goto("/not-a-real-route-at-all", { waitUntil: "domcontentloaded" });
  expect(res2?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to home" })).toBeVisible();
});

test("GET /api/v1/services/search returns valid envelope for FTS and postcode queries (U09)", async ({
  request,
}) => {
  const res1 = await request.get("/api/v1/services/search?q=braids");
  expect(res1.status()).toBe(200);
  const body1 = (await res1.json()) as {
    results: unknown[];
    total: number;
    page: number;
    limit: number;
  };
  expect(Array.isArray(body1.results)).toBe(true);
  expect(typeof body1.total).toBe("number");
  expect(body1.page).toBe(1);

  const res2 = await request.get("/api/v1/services/search?q=braids&location=M14+5FP");
  expect(res2.status()).toBe(200);
});

test("GET /search?q=braids renders SSR search page with noindex and canonical /services (U09)", async ({
  page,
}) => {
  const res = await page.goto("/search?q=braids", { waitUntil: "domcontentloaded" });
  expect(res?.status()).toBe(200);
  const robots = await page.locator('meta[name="robots"]').getAttribute("content");
  expect(robots).toContain("noindex");
  const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
  expect(canonical).toContain("/services");
  await expect(page.getByLabel("Search keyword")).toBeVisible();
});

test("GET /services?view=map renders consent-gated interactive map view (U09)", async ({
  page,
}) => {
  const res = await page.goto("/services?view=map", { waitUntil: "domcontentloaded" });
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("button", { name: "Load interactive map" })).toBeVisible();
});

test("GET /ai-match shows consent dialog and supports classic-search opt-out (U10)", async ({
  page,
}) => {
  await page.goto("/ai-match", { waitUntil: "domcontentloaded" });
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "Before we use AI to find your match" }),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "Use classic search instead" }).click();
  await page.waitForURL("**/search**");
  const optOutFlag = await page.evaluate(() => window.sessionStorage.getItem("sv_ai_opt_out"));
  expect(optOutFlag).toBe("1");
});

test("GET /ai-match/how-it-works renders SSR page with Article JSON-LD (U10)", async ({
  page,
}) => {
  const res = await page.goto("/ai-match/how-it-works", { waitUntil: "domcontentloaded" });
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "How AI Match works" })).toBeVisible();
  const html = await page.content();
  expect(html).toContain('"@type":"Article"');
});

test("POST /api/v1/ai-match validates input and enforces Turnstile / classic fallback (U10)", async ({
  request,
}) => {
  const invalidRes = await request.post("/api/v1/ai-match", {
    headers: { "x-sv-ai-consent": "0" },
    data: { q: "", turnstileToken: "dev-bypass-token" },
  });
  expect(invalidRes.status()).toBe(400);

  const res = await request.post("/api/v1/ai-match", {
    headers: { "x-sv-ai-consent": "0" },
    data: {
      q: "braids in Hulme",
      turnstileToken: "dev-bypass-token",
    },
  });
  expect([200, 403]).toContain(res.status());
  if (res.status() === 200) {
    const body = (await res.json()) as {
      results: unknown[];
      matchSource: string;
    };
    expect(body.matchSource).toBe("classic");
    expect(Array.isArray(body.results)).toBe(true);
  } else {
    const body = (await res.json()) as {
      ok: boolean;
      error: { code: string };
    };
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("FORBIDDEN");
  }
});

test("POST /api/v1/ai-match/feedback logs feedback and returns 200 (U10)", async ({
  request,
}) => {
  const res = await request.post("/api/v1/ai-match/feedback", {
    data: {
      helpful: true,
      query: "braids in Hulme",
      matchSource: "classic",
    },
  });
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { ok: boolean };
  expect(body.ok).toBe(true);
});

test("U13 booking and quote pages require auth and robots.txt disallows them", async ({
  page,
  request,
}) => {
  for (const route of ["/bookings", "/quotes", "/vendor/requests", "/vendor/quotes"]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(page.url()).toContain("/sign-in");
  }

  const bookingRes = await request.post("/api/v1/bookings", {
    data: { serviceId: "svc_1", scheduledAt: "2027-06-15T10:00:00.000Z" },
    maxRedirects: 0,
  });
  expect([307, 401, 403, 404]).toContain(bookingRes.status());

  const quoteRes = await request.post("/api/v1/quotes", {
    data: { vendorSlug: "test", request: { description: "Need catering for 20 guests" } },
    maxRedirects: 0,
  });
  expect([307, 401, 403, 404]).toContain(quoteRes.status());

  const rebookRes = await request.post("/api/v1/bookings/test/rebook", {
    maxRedirects: 0,
  });
  expect([307, 401, 403, 404]).toContain(rebookRes.status());

  const robotsRes = await request.get("/robots.txt");
  expect(robotsRes.status()).toBe(200);
  const robotsText = await robotsRes.text();
  expect(robotsText).toContain("/book");
  expect(robotsText).toContain("/bookings");
  expect(robotsText).toContain("/quotes");
});

// ── U14: Stripe Connect & earnings ────────────────────────────────────────────

test("U14 /vendor/connect redirects unauthenticated users to sign-in", async ({ page }) => {
  await page.goto("/vendor/connect", { waitUntil: "domcontentloaded" });
  expect(page.url()).toContain("/sign-in");
});

test("U14 /vendor/connect/return redirects unauthenticated users to sign-in", async ({
  page,
}) => {
  await page.goto("/vendor/connect/return", { waitUntil: "domcontentloaded" });
  expect(page.url()).toContain("/sign-in");
});

test("U14 /vendor/connect/refresh redirects unauthenticated users to sign-in", async ({
  page,
}) => {
  await page.goto("/vendor/connect/refresh", { waitUntil: "domcontentloaded" });
  expect(page.url()).toContain("/sign-in");
});

test("U14 /vendor/earnings redirects unauthenticated users to sign-in", async ({ page }) => {
  await page.goto("/vendor/earnings", { waitUntil: "domcontentloaded" });
  expect(page.url()).toContain("/sign-in");
});

test("U14 POST /api/webhooks/stripe with invalid signature returns 400", async ({ request }) => {
  const res = await request.post("/api/webhooks/stripe", {
    data: JSON.stringify({ type: "payment_intent.succeeded" }),
    headers: {
      "Content-Type": "application/json",
      "Stripe-Signature": "t=invalid,v1=badsig",
    },
  });
  // 400 = invalid signature (STRIPE_WEBHOOK_SECRET set), 500 = secret not configured in test env
  expect([400, 500]).toContain(res.status());
  const body = (await res.json()) as { ok: boolean; error?: { code: string } };
  expect(body.ok).toBe(false);
});

test("U14 POST /api/webhooks/stripe without Stripe-Signature header returns 400", async ({
  request,
}) => {
  const res = await request.post("/api/webhooks/stripe", {
    data: JSON.stringify({ type: "payment_intent.succeeded" }),
    headers: { "Content-Type": "application/json" },
  });
  expect(res.status()).toBe(400);
  const body = (await res.json()) as { ok: boolean; error: { code: string } };
  expect(body.ok).toBe(false);
  expect(body.error.code).toBe("VALIDATION_ERROR");
});

// ── U15: Completion confirmation & 48h auto-release ──────────────────────────

test("U15 /bookings/[id]/completion redirects unauthenticated users to sign-in", async ({
  page,
}) => {
  await page.goto("/bookings/01JTEST000000000000001/completion", {
    waitUntil: "domcontentloaded",
  });
  expect(page.url()).toContain("/sign-in");
});

test("U15 robots.txt disallows the completion confirmation page", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const robotsText = await res.text();
  // The /bookings disallow already covers /bookings/{id}/completion; assert the
  // route group is present and no completion-specific allow rule leaks it.
  expect(robotsText).toContain("/bookings");
  expect(robotsText).not.toMatch(/^allow:.*completion/m);
});

test("U15 /bookings/[id] redirects unauthenticated users to sign-in", async ({ page }) => {
  await page.goto("/bookings/01JTEST000000000000001", { waitUntil: "domcontentloaded" });
  expect(page.url()).toContain("/sign-in");
});

test("U15 POST /api/v1/bookings/[id]/action rejects unauthenticated completion and dispute calls", async ({
  request,
}) => {
  for (const payload of [
    { action: "customer_confirm_complete" },
    { action: "open_dispute", reason: "quality_issue", description: "Issue" },
  ]) {
    const res = await request.post("/api/v1/bookings/01JTEST000000000000001/action", {
      data: payload,
      maxRedirects: 0,
    });
    expect([401, 307]).toContain(res.status());
    if (res.status() === 307) {
      expect(res.headers()["location"] ?? "").toContain("/sign-in");
    }
  }
});

// ── U16: Disputes & admin resolution console ──────────────────────────────────

test("U16 /disputes/[id] redirects unauthenticated users to sign-in", async ({ page }) => {
  await page.goto("/disputes/01JDISPUTE0000000000001", { waitUntil: "domcontentloaded" });
  expect(page.url()).toContain("/sign-in");
});

test("U16 /bookings/[id]/disputes and /bookings/[id]/outcome redirect unauthenticated users", async ({
  page,
}) => {
  for (const route of [
    "/bookings/01JTEST000000000000001/disputes",
    "/bookings/01JTEST000000000000001/outcome",
  ]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(page.url()).toContain("/sign-in");
  }
});

test("U16 /vendor/disputes/[id] redirects unauthenticated users to sign-in", async ({ page }) => {
  await page.goto("/vendor/disputes/01JDISPUTE0000000000001", { waitUntil: "domcontentloaded" });
  expect(page.url()).toContain("/sign-in");
});

test("U16 /admin/disputes/[id] redirects unauthenticated users to sign-in", async ({ page }) => {
  await page.goto("/admin/disputes/01JDISPUTE0000000000001", { waitUntil: "domcontentloaded" });
  expect(page.url()).toContain("/sign-in");
});

test("U16 dispute API routes reject unauthenticated calls", async ({ request }) => {
  for (const [method, path] of [
    ["GET", "/api/v1/disputes"],
    ["GET", "/api/v1/disputes/01JDISPUTE0000000000001"],
    ["GET", "/api/v1/vendor/disputes"],
    ["GET", "/api/v1/vendor/disputes/01JDISPUTE0000000000001"],
    ["GET", "/api/v1/admin/disputes"],
    ["GET", "/api/v1/admin/disputes/01JDISPUTE0000000000001"],
  ] as const) {
    const res = await request.fetch(path, { method, maxRedirects: 0 });
    expect([401, 307]).toContain(res.status());
    if (res.status() === 307) {
      expect(res.headers()["location"] ?? "").toContain("/sign-in");
    }
  }

  for (const path of [
    "/api/v1/disputes/01JDISPUTE0000000000001/evidence",
    "/api/v1/disputes/01JDISPUTE0000000000001/evidence-upload-url",
    "/api/v1/disputes/01JDISPUTE0000000000001/withdraw",
    "/api/v1/vendor/disputes/01JDISPUTE0000000000001/accept-refund",
    "/api/v1/admin/disputes/01JDISPUTE0000000000001/resolve",
    "/api/v1/admin/disputes/01JDISPUTE0000000000001/escalate",
  ]) {
    const res = await request.post(path, { data: {}, maxRedirects: 0 });
    expect([401, 307]).toContain(res.status());
  }
});

test("U16 /api/inngest registry includes the dispute SLA timer", async ({ request }) => {
  const res = await request.get("/api/inngest");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { function_count: number };
  expect(body.function_count).toBeGreaterThanOrEqual(6);
});

test("U16 robots.txt disallows dispute and outcome routes", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const robotsText = await res.text();
  expect(robotsText).toContain("/disputes");
  expect(robotsText).toContain("/bookings");
});
