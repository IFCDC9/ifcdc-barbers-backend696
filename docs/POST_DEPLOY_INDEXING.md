# Post-deploy indexing check (after Render publish)

Run **after** Founder merges and Render static `ifcdc-barbers-frontend` has published.  
This PR does **not** deploy. DNS is **not** in this release (Founder only).

Use a normal User-Agent. Confirm bodies, not only status codes (SPA rewrite can return **200 HTML** for missing files).

```bash
UA='Mozilla/5.0'

# robots.txt must be text, not the SPA shell
curl -sS -D - -A "$UA" -o /tmp/barbers-robots.txt https://ifcdcbarbersapp.com/robots.txt
head -n 20 /tmp/barbers-robots.txt
# Expect: HTTP 200, Content-Type text/plain (or charset variant)
# Body starts with: User-agent:
# Must contain: Allow: /
# Must NOT contain: Disallow:  (private shells use noindex after JS)
# Must NOT contain: <!DOCTYPE html> or <div id="root">

# sitemap.xml must be XML, not index.html
curl -sS -D - -A "$UA" -o /tmp/barbers-sitemap.xml https://ifcdcbarbersapp.com/sitemap.xml
head -n 20 /tmp/barbers-sitemap.xml
# Expect: HTTP 200, Content-Type application/xml or text/xml
# Body starts with: <?xml
# Must include: https://ifcdcbarbersapp.com/find-a-barber
# Must NOT contain: /sites/ (no invented tenant shops)
# Must NOT contain: <div id="root">

# Static social / icon assets (must be image or JSON, not HTML)
curl -sSI -A "$UA" https://ifcdcbarbersapp.com/favicon.ico
curl -sSI -A "$UA" https://ifcdcbarbersapp.com/favicon-32x32.png
curl -sSI -A "$UA" https://ifcdcbarbersapp.com/apple-touch-icon.png
curl -sSI -A "$UA" https://ifcdcbarbersapp.com/site.webmanifest
curl -sSI -A "$UA" https://ifcdcbarbersapp.com/images/ifcdc-gold-ring-artwork.jpg
# Expect image/* or application/manifest+json or application/octet-stream — not text/html
```

## How Googlebot sees first paint vs JS

This is a Vite SPA. Render rewrites unknown paths to `index.html`, so **every URL first-paints the same static shell**.

| Stage | What Google sees |
|-------|------------------|
| HTTP HTML (no JS) | Generic `<title>IFCDC Barbers</title>`, brand `og:image`, **no** `rel=canonical`, **no** homepage description, **no** `og:url`. Same bytes for `/`, `/about`, `/profile`, `/sites/:key`. |
| After JS (Googlebot evergreen Chromium) | `DocumentSeo` is the **only** source of title, description, canonical, and robots. Unique tags per marketing route. Private shells get `noindex,nofollow`. Published tenant sites (`GET /api/websites/public/:key` succeeds because `published` is set) get `index,follow`; unpublished or missing stay `noindex,nofollow`. |

Do not put homepage canonical/title/description back into `index.html`. Google Search Central treats conflicting static and JavaScript canonicals as competing signals.

View Source is the first-paint shell. Elements after load is the live head.

| URL | Canonical after JS | Title contains | robots |
|-----|--------------------|----------------|--------|
| `/` | `https://ifcdcbarbersapp.com/` | Find barbers, shops | `index,follow` |
| `/find-a-barber` | `https://ifcdcbarbersapp.com/find-a-barber` | Find a barber | `index,follow` |
| `/about` | `https://ifcdcbarbersapp.com/about` | About IFCDC | `index,follow` |
| `/styles` | `https://ifcdcbarbersapp.com/styles` | Styles gallery | `index,follow` |
| `/discover` | `https://ifcdcbarbersapp.com/discover` | Discover styles | `index,follow` |
| `/privacy` | `https://ifcdcbarbersapp.com/privacy` | Privacy Policy | `index,follow` |
| `/terms` | `https://ifcdcbarbersapp.com/terms` | Terms and Conditions | `index,follow` |
| `/signup-business` | `https://ifcdcbarbersapp.com/signup-business` | New shop onboarding | `index,follow` |
| `/booking` or `/profile` | matching path | `noindex,nofollow` | `noindex,nofollow` |
| `/sites/:key` published | matching path | shop name | `index,follow` |
| `/sites/:key` unpublished or missing | matching path | generic | `noindex,nofollow` |

## Search Console

Only after robots + sitemap pass the curl checks, Founder submits the sitemap in the **already verified** domain property. Verification steps: `docs/GOOGLE_SEARCH_CONSOLE_GODADDY.md` (not executed by agents).
