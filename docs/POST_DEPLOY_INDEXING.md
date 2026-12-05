# Post-deploy indexing check (after Render publish)

Run **after** Founder merges and Render static `ifcdc-barbers-frontend` has published.  
This PR does **not** deploy.

Use a normal User-Agent. Confirm bodies, not only status codes (SPA rewrite can return **200 HTML** for missing files).

```bash
UA='Mozilla/5.0'

# robots.txt must be text, not the SPA shell
curl -sS -D - -A "$UA" -o /tmp/barbers-robots.txt https://ifcdcbarbersapp.com/robots.txt
head -n 20 /tmp/barbers-robots.txt
# Expect: HTTP 200, Content-Type text/plain (or charset variant)
# Body starts with: User-agent:
# Must NOT contain: <!DOCTYPE html> or <div id="root">

# sitemap.xml must be XML, not index.html
curl -sS -D - -A "$UA" -o /tmp/barbers-sitemap.xml https://ifcdcbarbersapp.com/sitemap.xml
head -n 20 /tmp/barbers-sitemap.xml
# Expect: HTTP 200, Content-Type application/xml or text/xml
# Body starts with: <?xml
# Must include: https://ifcdcbarbersapp.com/find-a-barber
# Must NOT contain: <div id="root">

# Static social / icon assets (must be image or JSON, not HTML)
curl -sSI -A "$UA" https://ifcdcbarbersapp.com/favicon.ico
curl -sSI -A "$UA" https://ifcdcbarbersapp.com/favicon-32x32.png
curl -sSI -A "$UA" https://ifcdcbarbersapp.com/apple-touch-icon.png
curl -sSI -A "$UA" https://ifcdcbarbersapp.com/site.webmanifest
curl -sSI -A "$UA" https://ifcdcbarbersapp.com/images/ifcdc-gold-ring-artwork.jpg
# Expect image/* or application/manifest+json or application/octet-stream — not text/html
```

## Canonical / titles (JS)

Home HTML still has the homepage canonical as first paint. After hydration, `DocumentSeo` sets a **per-route** canonical and unique title. Confirm in a browser (View Source is the shell; Elements after load is the live head):

| URL | Canonical | Title contains |
|-----|-----------|----------------|
| `/` | `https://ifcdcbarbersapp.com/` | Find barbers, shops |
| `/find-a-barber` | `https://ifcdcbarbersapp.com/find-a-barber` | Find a barber |
| `/about` | `https://ifcdcbarbersapp.com/about` | About IFCDC |
| `/styles` | `https://ifcdcbarbersapp.com/styles` | Styles gallery |
| `/discover` | `https://ifcdcbarbersapp.com/discover` | Discover styles |
| `/privacy` | `https://ifcdcbarbersapp.com/privacy` | Privacy Policy |
| `/terms` | `https://ifcdcbarbersapp.com/terms` | Terms and Conditions |
| `/signup-business` | `https://ifcdcbarbersapp.com/signup-business` | New shop onboarding |
| `/booking` or `/profile` | matching path | `noindex,nofollow` in robots meta |

## Search Console

Only after robots + sitemap pass the curl checks, Founder submits the sitemap in the **already verified** domain property. Verification steps: `docs/GOOGLE_SEARCH_CONSOLE_GODADDY.md` (not executed by agents).
