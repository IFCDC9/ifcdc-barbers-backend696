-- Rollback for beauty-ip-reporting.sql.
-- Apply only to BEAUTY_DATABASE_URL after Founder authorization.
-- Drops only the IP complaint tables. Catalog, checkout, orders, refunds, and payments stay unchanged.
-- If any complaint or audit rows exist, stop and restore from the pre-apply backup instead.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.beauty_ip_complaints') IS NOT NULL
     AND EXISTS (SELECT 1 FROM beauty_ip_complaints) THEN
    RAISE EXCEPTION 'beauty_ip_rollback_requires_empty_complaints_or_backup_restore';
  END IF;
  IF to_regclass('public.beauty_ip_complaint_audit') IS NOT NULL
     AND EXISTS (SELECT 1 FROM beauty_ip_complaint_audit) THEN
    RAISE EXCEPTION 'beauty_ip_rollback_requires_empty_audit_or_backup_restore';
  END IF;
END $$;

DROP TABLE IF EXISTS beauty_ip_complaint_audit;
DROP TABLE IF EXISTS beauty_ip_complaints;
COMMIT;
