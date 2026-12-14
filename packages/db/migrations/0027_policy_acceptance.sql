-- U31: Policy Enforcement Hooks & Policy Versioning
-- Expand-only: add last_accepted_policy_version_id to users,
-- and require_reacceptance boolean to policy_versions.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS last_accepted_policy_version_id text
    REFERENCES policy_versions(id) ON DELETE SET NULL;

ALTER TABLE policy_versions
  ADD COLUMN IF NOT EXISTS require_reacceptance boolean NOT NULL DEFAULT false;
