# Google Search Console — domain verification (Founder only)

**Status:** Procedure only. **Do not execute** until Founder authorizes.  
**Do not** change GoDaddy A/CNAME records from this document.  
**Do not** create a new Google Cloud project, enable extra APIs, or spend.

Search Console verification for `ifcdcbarbersapp.com` stays **Founder-authorized** on the existing corporate Google account.

## Why this is a TXT record

Google Search Console domain-property verification asks Google to see a **DNS TXT** record on the apex. GoDaddy already holds `ifcdcbarbersapp.com`. Adding TXT does not replace the live Render/Cloudflare website records if you add **only** the Google-provided TXT and leave A/CNAME/forwarding untouched.

## Preconditions

- Founder is signed into the **existing** corporate Google account (same account used for IFCDC / HQ Search Console). Do not create a paid Google Workspace or Cloud billing account for this.
- You can open **GoDaddy → DNS** for `ifcdcbarbersapp.com`.
- Tessa / agents must **not** call GoDaddy APIs or click Save in DNS.

## Steps (Founder)

1. Open [Google Search Console](https://search.google.com/search-console) with the corporate Google account.
2. Add property → **Domain** → enter `ifcdcbarbersapp.com` (domain property, not a URL-prefix property).
3. Choose **DNS record** verification. Copy the TXT value Google shows (starts with `google-site-verification=`).
4. In **GoDaddy DNS** for `ifcdcbarbersapp.com`:
   - Add **TXT**
   - Host / Name: `@` (apex)
   - Value: the exact Google string (quotes not required unless GoDaddy adds them)
   - TTL: default
   - **Do not** edit A records, CNAME for `www`, MX, or forwarding.
5. In Search Console click **Verify**. DNS can take minutes to hours. Re-check; do not add a second TXT with a different value unless Google issues a new token for this property.
6. After verified: **Sitemaps** → submit `https://ifcdcbarbersapp.com/sitemap.xml` **only after** production deploy has that file as XML (see `docs/POST_DEPLOY_INDEXING.md`).

## Out of scope

- No URL-prefix property for `https://ifcdc.org` in this procedure (HQ owns that).
- No Cloudflare/Render env changes.
- No extra Google Cloud spend, Maps, or unused APIs.
- No production deploy from this PR.

## Rollback

Delete the single `google-site-verification` TXT if verification must be abandoned. Leave website A/CNAME as they are.
