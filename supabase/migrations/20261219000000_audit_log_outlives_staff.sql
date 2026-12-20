-- =============================================================================
-- Deleting a staff account failed: admin_audit_log.admin_id referenced auth.users
-- with no ON DELETE action, so any audit entry blocked DELETE /api/account (after
-- the route had already removed the user's photos). The audit trail has to outlive
-- the account, so the id stays as a plain value and the foreign key goes.
-- =============================================================================

alter table public.admin_audit_log drop constraint if exists admin_audit_log_admin_id_fkey;
