-- U28: orders.payment_id — denormalised FK to payments for fast O(1) lookup.
-- The payments table already has orderId; this gives the reverse direction
-- without an additional JOIN in every order detail fetch.
-- Nullable because orders created by U25 have no Payment row yet.
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_id" TEXT REFERENCES "payments"("id");
CREATE INDEX IF NOT EXISTS "orders_payment_id_idx" ON "orders"("payment_id");
