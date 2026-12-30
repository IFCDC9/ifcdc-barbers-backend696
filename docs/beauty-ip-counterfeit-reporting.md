# Beauty Supply intellectual property and counterfeit reporting

Prepared for Founder authorization. This packet does not deploy production, enable live checkout, merge PR #42, modify IFCDC.org, or change PayPal, commission, refund, or checkout configuration.

PayPal Connected Path reference: `006PX00000kPaU2YAK`.

## Public surfaces after Founder frontend and API deployment

- Policy: `https://ifcdcbarbersapp.com/beauty-supply/ip-policy`
- Report form: `https://ifcdcbarbersapp.com/beauty-supply/report-ip`
- Super Admin dashboard: `https://ifcdcbarbersapp.com/admin/beauty-supply/ip-compliance`

The storefront remains Coming Soon. The public report and policy links are available on that prelaunch page.

## Migration safety

`scripts/migrations/beauty-ip-reporting.sql` is additive. It creates `beauty_ip_complaints` and `beauty_ip_complaint_audit` only. It does not alter catalog, checkout, order, refund, commission, or PayPal tables.

Safety controls:
- Transaction wrapped in `BEGIN` / `COMMIT`
- Check constraints for case reference, status, complaint type, AURA category, and notify status
- Foreign key from audit rows to the complaint case
- Indexes for queue and audit lookup
- Row Level Security enabled
- `PUBLIC`, and `anon` / `authenticated` when those roles exist, revoked
- No browser policies; access stays on the server database role
- Runtime API no longer auto-creates tables. Missing schema returns `complaint_unavailable` until the migration is applied

Apply only to the dedicated Beauty database named by `BEAUTY_DATABASE_URL`. Do not apply to Barbers `DATABASE_URL` or to production Supabase project `vtkxuagevtiwtoheomjt`.

## Backup and rollback

Before apply:
1. Confirm dedicated Beauty database identity.
2. Run `node scripts/backup-beauty-ip-reporting.mjs` to write a JSON snapshot under `backups/` and a `pg_dump` if `pg_dump` is available.
3. Keep the backup off the public site and out of git.

Rollback:
- If both IP tables are empty, apply `scripts/migrations/beauty-ip-reporting-rollback.sql`.
- If any complaint or audit rows exist, do not drop the tables. Restore from the pre-apply backup.
- Then redeploy the previous production API and frontend commits.

## Deployment sequence after Founder authorization

1. Record the authorized commit SHA from this pull request.
2. Back up the dedicated Beauty database.
3. Apply `scripts/migrations/beauty-ip-reporting.sql` with `BEAUTY_IP_SQL_APPLY=founder-authorized node scripts/apply-beauty-ip-reporting-sql.mjs`.
4. Verify RLS is enabled and browser roles have no grants.
5. Manually deploy the production Beauty API. Keep Auto-Deploy off.
6. Deploy the matching Coming Soon frontend. Do not activate the storefront.
7. Confirm checkout-config still reports live checkout closed, coming soon, and sandbox listings hidden.
8. Immediately verify the public policy, anonymous report form, actual `service@ifcdc.org` delivery, and protected Super Admin dashboard.

Do not merge PR #42 as part of this packet.

## Immediate post-deploy verification

1. `GET /api/beauty/ip/policy` returns `dmcaAgentRegistered: false` and `safeHarborClaimed: false`.
2. `https://ifcdcbarbersapp.com/beauty-supply/ip-policy` shows the published policy.
3. `https://ifcdcbarbersapp.com/beauty-supply` still shows Coming Soon and the public report link.
4. Submit one Founder-authorized test complaint from `/beauty-supply/report-ip` without signing in. Record the case reference.
5. Confirm `service@ifcdc.org` received the notice for that case reference.
6. Confirm an unauthenticated visit to `/admin/beauty-supply/ip-compliance` redirects to login, and unauthenticated `GET /api/beauty/admin/ip/complaints` returns 401.
7. Founder signs in and opens the case on the Super Admin dashboard. Do not remove a live listing or suspend a seller unless a real infringing listing exists.
8. Reconfirm live checkout remains closed.

## Local evidence

Verified on 29 Dec 2026 against a local Vite app and memory-store API. No production complaint was submitted.

- Case reference issued: `IP-20261230-D98FDDA3`
- Notice queued to `service@ifcdc.org`
- AURA category: `counterfeit`
- Unauthenticated admin queue returned `401`
- Unauthenticated dashboard visit redirected to `/login`

## Legal flags

- This implementation does not register a DMCA designated agent.
- This implementation does not claim DMCA safe-harbor protection.
- Copyright notice-and-takedown safe harbor generally requires Copyright Office designated-agent registration, a published agent address, repeat-infringer handling, and a counter-notice process.
- Counterfeit and trademark reports are handled as marketplace compliance complaints, not as a verified DMCA program.
