# IFCDC Barbers public indexing — release and rollback

**PR:** `seo/public-indexing` on `IFCDC9/ifcdc-barbers-backend696`  
**This document does not merge, deploy, change DNS, or spend.**  
**DNS stays Founder-only.** Do not merge HQ #105. Do not interrupt AT-30.

## What this ships

Frontend-only SEO for the Render static site `ifcdc-barbers-frontend` (`rootDir: client`):

- One source of truth: `DocumentSeo` + `client/src/lib/publicSeo.js`
- Generic first-paint `index.html` (no homepage canonical/title/description)
- `robots.txt` allows crawl of the SPA; private shells use `noindex` after JS; `RequireRole` unchanged
- Static `sitemap.xml` lists marketing/legal URLs only (no invented `/sites/:key` shops)
- Published tenant sites become indexable only when `websiteService.publicSite` succeeds

## Merge (Founder / KeeKee)

1. Beauty commission test `tests/freeAccessPolicy.test.mjs` (`beautyBagTotals`) is a **pre-existing FAIL** on both `origin/main` and this SHA (`commissionCents` actual `0`, expected `200`). Live policy is `flat_buyer_fee_v2` (no seller commission). Do **not** change commercial pricing to force a pass. This PR does not change `beautyOrderPricing.js`.
2. Review this PR only. Do **not** merge HQ #105 as part of this release.
3. Merge **this** PR to `main` on `IFCDC9/ifcdc-barbers-backend696` when Founder accepts.
4. Render static `ifcdc-barbers-frontend` auto-deploys `main` (`render.yaml`: `npm install && VITE_MULTI_LANGUAGE_DROPDOWN_V2=1 npm run build`, publish `client/dist`).
5. Backend `ifcdc-barbers-backend696` does not need a deploy for this SEO-only change unless `main` auto-deploys it. Ignore client-only paths if using path filters.
6. **Do not** change GoDaddy, Cloudflare, or Render custom domains as part of this release.
7. After static publish, run `docs/POST_DEPLOY_INDEXING.md` curls. Then Founder may submit `sitemap.xml` in Search Console.

## Rollback to previous Render static

If the new static build is wrong:

1. Render → **ifcdc-barbers-frontend** → **Deploys**.
2. Open the **previous successful** static deploy (the one live before this PR).
3. **Rollback** / redeploy that build. Do not create a new service.
4. Confirm `https://ifcdc-barbers-frontend.onrender.com` (and the custom domain **if it already points there**) serve the prior `index.html`.
5. Do **not** edit DNS to roll back. If the custom domain still points at Render, the prior static files are enough.
6. Optionally revert the git merge on `main` with a reverse commit after rollback is live.

Backend API rollback is not required for this SEO change.

## Out of scope

- No DNS, no GoDaddy, no Cloudflare record edits
- No commercial pricing / `beautyBagTotals` policy changes
- No AT-30 soak interruption
- No HQ PR #105 merge
- No spend
