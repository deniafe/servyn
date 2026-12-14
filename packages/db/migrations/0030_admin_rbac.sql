-- U35: Multi-role Admin RBAC, Super-Admin Hierarchy & Gmail-Only Admin Invitations (AD-52)
ALTER TABLE users
  ADD COLUMN admin_roles TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE users
  ADD CONSTRAINT users_admin_roles_check
  CHECK (admin_roles <@ ARRAY['super_admin', 'support', 'trust_ops', 'social_growth', 'finance']::TEXT[]);

-- Backfill existing admins as super_admin so no existing admin loses access
UPDATE users
SET admin_roles = ARRAY['super_admin']::TEXT[]
WHERE is_admin = true AND cardinality(admin_roles) = 0;

-- Ensure initial super admin account has super_admin if already registered
UPDATE users
SET
  is_admin = true,
  admin_roles = CASE
    WHEN 'super_admin' = ANY(admin_roles) THEN admin_roles
    ELSE array_append(admin_roles, 'super_admin')
  END
WHERE LOWER(email) = 'deniafe@gmail.com';

CREATE INDEX users_admin_roles_gin_idx ON users USING GIN (admin_roles);

-- Gmail-only admin invitation table
CREATE TABLE admin_invitations (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  admin_roles TEXT[] NOT NULL,
  invited_by TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  accepted_by_user_id TEXT REFERENCES users(id),
  accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT admin_invitations_roles_check
    CHECK (
      cardinality(admin_roles) >= 1
      AND admin_roles <@ ARRAY['super_admin', 'support', 'trust_ops', 'social_growth', 'finance']::TEXT[]
    )
);

CREATE UNIQUE INDEX admin_invitations_token_idx ON admin_invitations(token);
CREATE INDEX admin_invitations_email_idx ON admin_invitations(LOWER(email));
CREATE INDEX admin_invitations_status_idx ON admin_invitations(status);
