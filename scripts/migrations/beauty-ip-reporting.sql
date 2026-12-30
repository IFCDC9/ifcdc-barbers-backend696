-- Dedicated Beauty IP and counterfeit complaint schema.
-- Apply only to BEAUTY_DATABASE_URL after a Founder-authorized backup.
-- Do not apply to DATABASE_URL or to the Barbers project.
-- Additive only: creates new tables. Does not alter catalog, checkout, orders, refunds, or payments.
BEGIN;

CREATE TABLE IF NOT EXISTS beauty_ip_complaints (
  case_ref text PRIMARY KEY CHECK (case_ref ~ '^IP-[0-9]{8}-[A-F0-9]{8}$'),
  status text NOT NULL CHECK (status IN ('received','under_review','awaiting_seller','resolved_removed','resolved_no_action','closed')),
  complaint_type text NOT NULL CHECK (complaint_type IN ('counterfeit','trademark','copyright','patent','other')),
  aura_category text NOT NULL CHECK (aura_category IN ('counterfeit','trademark','copyright','patent','other','insufficient_detail')),
  aura_confidence text NOT NULL CHECK (aura_confidence IN ('low','medium','high')),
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
  notify_status text NOT NULL DEFAULT 'pending' CHECK (notify_status IN ('pending','notified','notify_failed','notify_unavailable')),
  client_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS beauty_ip_complaint_audit (
  id bigserial PRIMARY KEY,
  case_ref text NOT NULL REFERENCES beauty_ip_complaints(case_ref),
  actor_id text NOT NULL,
  action text NOT NULL,
  reason text NOT NULL DEFAULT '',
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS beauty_ip_complaints_created_at_idx
  ON beauty_ip_complaints (created_at DESC);
CREATE INDEX IF NOT EXISTS beauty_ip_complaints_status_created_at_idx
  ON beauty_ip_complaints (status, created_at DESC);
CREATE INDEX IF NOT EXISTS beauty_ip_complaint_audit_case_ref_created_at_idx
  ON beauty_ip_complaint_audit (case_ref, created_at ASC);

ALTER TABLE beauty_ip_complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty_ip_complaint_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON beauty_ip_complaints, beauty_ip_complaint_audit FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON beauty_ip_complaints, beauty_ip_complaint_audit FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON beauty_ip_complaints, beauty_ip_complaint_audit FROM authenticated;
  END IF;
END $$;

-- No browser policies: access exclusively through the server database role.
COMMIT;
