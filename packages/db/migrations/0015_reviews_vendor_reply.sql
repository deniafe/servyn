-- U17: expand-only migration — adds vendor reply columns to reviews.
-- The booking_or_order XOR constraint and all other constraints are untouched.
ALTER TABLE "reviews"
  ADD COLUMN IF NOT EXISTS "vendor_reply" text,
  ADD COLUMN IF NOT EXISTS "vendor_replied_at" timestamptz;
