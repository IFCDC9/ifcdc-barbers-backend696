-- Production Beauty checkout schema. Apply only to the dedicated Beauty production
-- database named by BEAUTY_DATABASE_URL. Do not apply this file to the d8ui sandbox
-- database, and do not apply sandbox certified records into production.
-- buyer_id is a Barbers app_users UUID. The dedicated Beauty database does not
-- host app_users, so this column is not a foreign key. Auth stays on DATABASE_URL.
BEGIN;
CREATE TABLE IF NOT EXISTS beauty_sandbox_orders (
  id uuid PRIMARY KEY,
  buyer_id uuid NOT NULL,
  request_key uuid NOT NULL,
  basket_hash text NOT NULL,
  partner_client_id text NOT NULL,
  partner_id text NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','paypal_created','capture_pending','paid','review_required','cancelled')),
  quote jsonb NOT NULL,
  bindings jsonb NOT NULL,
  paypal_order_id text UNIQUE,
  approval_url text,
  expires_at timestamptz NOT NULL DEFAULT (now()+interval '30 minutes'),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  refund_status text NOT NULL DEFAULT 'none' CHECK(refund_status IN ('none','requested','pending','completed','review_required','external_review')),
  fulfillment_status text NOT NULL DEFAULT 'processing' CHECK(fulfillment_status IN ('processing','ready','collected','halted')),
  payment_review boolean NOT NULL DEFAULT false,
  inventory_restocked boolean NOT NULL DEFAULT false,
  merchandise_returned boolean NOT NULL DEFAULT false,
  UNIQUE(buyer_id,request_key)
);
CREATE TABLE IF NOT EXISTS beauty_sandbox_captures (
  capture_id text PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES beauty_sandbox_orders(id),
  seller_id text NOT NULL,
  details jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS beauty_sandbox_order_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES beauty_sandbox_orders(id),
  event text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS beauty_sandbox_refunds (
 capture_id text PRIMARY KEY REFERENCES beauty_sandbox_captures(capture_id),
 order_id uuid NOT NULL REFERENCES beauty_sandbox_orders(id),
 request_id uuid NOT NULL UNIQUE,
 merchant_id text NOT NULL,
 amount_cents bigint NOT NULL CHECK(amount_cents>0),
 platform_fee_cents bigint NOT NULL CHECK(platform_fee_cents>=0),
 provider_refund_id text UNIQUE,
 status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','pending','completed','review_required')),
 result jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 checked_at timestamptz
);
CREATE TABLE IF NOT EXISTS beauty_sandbox_webhook_events (
 partner_client_id text NOT NULL,
 partner_id text NOT NULL,
 event_id text NOT NULL,
 event_type text NOT NULL,
 event_hash text NOT NULL,
 resource_summary jsonb NOT NULL,
 status text NOT NULL DEFAULT 'received' CHECK(status IN ('received','processing','processed','failed','unmatched')),
 lease_token uuid,
 lease_until timestamptz,
 attempts integer NOT NULL DEFAULT 0,
 verified_at timestamptz NOT NULL DEFAULT now(),
 processed_at timestamptz,
 PRIMARY KEY(partner_client_id,partner_id,event_id)
);
CREATE INDEX IF NOT EXISTS beauty_sandbox_orders_buyer_created ON beauty_sandbox_orders(buyer_id,created_at DESC);
ALTER TABLE beauty_sandbox_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty_sandbox_captures ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty_sandbox_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty_sandbox_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty_sandbox_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON beauty_sandbox_orders,beauty_sandbox_captures,beauty_sandbox_order_events,beauty_sandbox_refunds,beauty_sandbox_webhook_events FROM PUBLIC;
COMMIT;
