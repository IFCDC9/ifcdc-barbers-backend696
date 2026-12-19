-- Dedicated Beauty production product photographs. Apply only to BEAUTY_DATABASE_URL.
-- created_by is a Barbers app_users UUID and is not a foreign key here.
BEGIN;
CREATE TABLE IF NOT EXISTS beauty_product_photos (
  id uuid PRIMARY KEY,
  seller_id text NOT NULL,
  content_type text NOT NULL CHECK (content_type IN ('image/jpeg','image/png','image/webp')),
  bytes bytea NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE beauty_product_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON beauty_product_photos FROM PUBLIC;
COMMIT;
