-- U34: Make fee_waivers.ends_on nullable (open-ended waivers)
ALTER TABLE fee_waivers ALTER COLUMN ends_on DROP NOT NULL;

-- U34: Vendor invitation tracking table
CREATE TABLE vendor_invitations (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  note TEXT,
  admin_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'claimed', 'onboarded')),
  claimed_vendor_id TEXT REFERENCES vendor_profiles(id),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX vendor_invitations_token_idx ON vendor_invitations(token);
CREATE INDEX vendor_invitations_status_idx ON vendor_invitations(status);

-- U34: Extend fee_config singleton with seller onboarding mode (AD-49)
ALTER TABLE fee_config ADD COLUMN seller_onboarding_mode TEXT DEFAULT 'open'
  CHECK (seller_onboarding_mode IN ('open', 'invite_only', 'approval_only'));
