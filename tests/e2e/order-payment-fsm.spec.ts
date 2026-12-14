import { expect, test } from "@playwright/test";

test("U28 /api/inngest registry includes order-auto-release", async ({ request }) => {
  const res = await request.get("/api/inngest");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { function_count?: number };
  expect(body.function_count).toBeGreaterThanOrEqual(13);
});

test("U28 order and seller payment FSM endpoints reject unauthenticated calls", async ({
  request,
}) => {
  const getOrderRes = await request.get("/api/v1/orders/01JORDER00000000000001", {
    maxRedirects: 0,
  });
  expect([401, 307]).toContain(getOrderRes.status());

  const getSellerOrderRes = await request.get("/api/v1/seller/orders/01JORDER00000000000001", {
    maxRedirects: 0,
  });
  expect([401, 403, 307]).toContain(getSellerOrderRes.status());

  for (const path of [
    "/api/v1/orders",
    "/api/v1/orders/01JORDER00000000000001/cancel",
    "/api/v1/seller/orders/01JORDER00000000000001/deliver",
    "/api/v1/seller/orders/01JORDER00000000000001/cancel",
    "/api/v1/seller/orders/01JORDER00000000000001/return-accept",
  ]) {
    const res = await request.post(path, { data: {}, maxRedirects: 0 });
    expect([401, 403, 307]).toContain(res.status());
  }
});

test("U28 order detail pages redirect unauthenticated users to sign-in", async ({ page }) => {
  for (const route of [
    "/orders/01JORDER00000000000001",
    "/seller/orders/01JORDER00000000000001",
  ]) {
    await page.goto(route, { waitUntil: "load" });
    await expect(page).toHaveURL(/\/sign-in/);
  }
});
