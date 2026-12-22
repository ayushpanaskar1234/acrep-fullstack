-- REVIEW ONLY: execute as schema owner after approving the change.
-- Existing runtime role retains SELECT for login/profile reads and the
-- non-user table grants from the original setup.
BEGIN;
REVOKE UPDATE, INSERT ON TABLE acrep.users FROM acrep_app;
GRANT UPDATE (full_name, phone, address, city, pincode, account_type, is_active)
  ON TABLE acrep.users TO acrep_app;
GRANT INSERT (full_name, email, phone, password_hash, address, city, pincode, account_type, is_demo)
  ON TABLE acrep.users TO acrep_app;
-- Registration uses RETURNING *; SELECT on users is intentionally retained.
-- No INSERT/UPDATE privilege is granted for role or is_active insertion.
COMMIT;
