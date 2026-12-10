-- U13: idempotent data-only seed of PolicyVersion 1.0.0
-- (vendor 100% / customer >48h 100% / 24-48h 50% / <24h 0% / no-show 0%).
-- Bookings pin this version at creation (AD-09).
INSERT INTO "policy_versions" ("id", "version", "cancellation_rules", "refund_rules", "effective_from", "created_at")
VALUES (
  '01J8POLICYV1SEED0000000',
  '1.0.0',
  '{"vendorCancelPct":100,"customerMoreThan48hPct":100,"customer24to48hPct":50,"customerLess24hPct":0}'::jsonb,
  '{"noShowRefundPct":0}'::jsonb,
  NOW() - INTERVAL '1 day',
  NOW()
)
ON CONFLICT ("version") DO NOTHING;
