-- Rollback for beauty-ip-reporting.sql.
-- Apply only to BEAUTY_DATABASE_URL after Founder authorization.
-- Always copies complaint and audit rows into preservation tables first.
-- Populated complaint tables are retained so post-deploy records are not destroyed.
-- Empty complaint tables may be dropped after preservation succeeds.
BEGIN;

CREATE TABLE IF NOT EXISTS beauty_ip_complaints_preserved (
  case_ref text PRIMARY KEY,
  status text NOT NULL,
  complaint_type text NOT NULL,
  aura_category text NOT NULL,
  aura_confidence text NOT NULL,
  aura_rationale text NOT NULL,
  reporter_name text NOT NULL,
  reporter_email text NOT NULL,
  rights_holder text NOT NULL,
  listing_url text NOT NULL DEFAULT '',
  product_name text NOT NULL DEFAULT '',
  seller_name text NOT NULL DEFAULT '',
  description text NOT NULL,
  rights_description text NOT NULL,
  evidence_notes text NOT NULL DEFAULT '',
  seller_response text NOT NULL DEFAULT '',
  resolution text NOT NULL DEFAULT '',
  resolution_reason text NOT NULL DEFAULT '',
  listing_removed boolean NOT NULL DEFAULT false,
  seller_suspended boolean NOT NULL DEFAULT false,
  notify_status text NOT NULL DEFAULT 'pending',
  client_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  preserved_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS beauty_ip_complaint_audit_preserved (
  id bigint PRIMARY KEY,
  case_ref text NOT NULL,
  actor_id text NOT NULL,
  action text NOT NULL,
  reason text NOT NULL DEFAULT '',
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  preserved_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE beauty_ip_complaints_preserved ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty_ip_complaint_audit_preserved ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON beauty_ip_complaints_preserved, beauty_ip_complaint_audit_preserved FROM PUBLIC;

DO $$
DECLARE
  complaint_count integer := 0;
  audit_count integer := 0;
  preserved_complaints integer := 0;
  preserved_audit integer := 0;
BEGIN
  IF to_regclass('public.beauty_ip_complaints') IS NOT NULL THEN
    INSERT INTO beauty_ip_complaints_preserved (
      case_ref, status, complaint_type, aura_category, aura_confidence, aura_rationale,
      reporter_name, reporter_email, rights_holder, listing_url, product_name, seller_name,
      description, rights_description, evidence_notes, seller_response, resolution,
      resolution_reason, listing_removed, seller_suspended, notify_status, client_hash,
      created_at, updated_at, preserved_at
    )
    SELECT
      case_ref, status, complaint_type, aura_category, aura_confidence, aura_rationale,
      reporter_name, reporter_email, rights_holder, listing_url, product_name, seller_name,
      description, rights_description, evidence_notes, seller_response, resolution,
      resolution_reason, listing_removed, seller_suspended, notify_status, client_hash,
      created_at, updated_at, now()
    FROM beauty_ip_complaints
    ON CONFLICT (case_ref) DO UPDATE SET
      status = EXCLUDED.status,
      seller_response = EXCLUDED.seller_response,
      resolution = EXCLUDED.resolution,
      resolution_reason = EXCLUDED.resolution_reason,
      listing_removed = EXCLUDED.listing_removed,
      seller_suspended = EXCLUDED.seller_suspended,
      notify_status = EXCLUDED.notify_status,
      updated_at = EXCLUDED.updated_at,
      preserved_at = now();
    SELECT count(*) INTO complaint_count FROM beauty_ip_complaints;
    SELECT count(*) INTO preserved_complaints FROM beauty_ip_complaints_preserved p
      WHERE EXISTS (SELECT 1 FROM beauty_ip_complaints c WHERE c.case_ref = p.case_ref);
    IF preserved_complaints <> complaint_count THEN
      RAISE EXCEPTION 'beauty_ip_rollback_preservation_failed';
    END IF;
  END IF;

  IF to_regclass('public.beauty_ip_complaint_audit') IS NOT NULL THEN
    INSERT INTO beauty_ip_complaint_audit_preserved (
      id, case_ref, actor_id, action, reason, detail, created_at, preserved_at
    )
    SELECT id, case_ref, actor_id, action, reason, detail, created_at, now()
    FROM beauty_ip_complaint_audit
    ON CONFLICT (id) DO UPDATE SET
      action = EXCLUDED.action,
      reason = EXCLUDED.reason,
      detail = EXCLUDED.detail,
      preserved_at = now();
    SELECT count(*) INTO audit_count FROM beauty_ip_complaint_audit;
    SELECT count(*) INTO preserved_audit FROM beauty_ip_complaint_audit_preserved p
      WHERE EXISTS (SELECT 1 FROM beauty_ip_complaint_audit a WHERE a.id = p.id);
    IF preserved_audit <> audit_count THEN
      RAISE EXCEPTION 'beauty_ip_rollback_preservation_failed';
    END IF;
  END IF;

  IF complaint_count = 0 AND audit_count = 0 THEN
    DROP TABLE IF EXISTS beauty_ip_complaint_audit;
    DROP TABLE IF EXISTS beauty_ip_complaints;
  END IF;
END $$;

COMMIT;
