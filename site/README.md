# murmur site

murmur's site at https://murmurapp.app. The home page (US-066) carries the brushwork hero (US-079): what murmur is, a live pill to try, paint around it that the visitor can add to and save as a poster, the One drop film, one download button that picks Mac or Windows, and short answers to the first questions.

Since US-092 the site also has:

- **The docs.** Every file in `docs/` becomes its own page at `/docs/<name>/`, and `/docs/` lists them all with their questions. `docs/` stays the single source of truth. A deploy build reads the docs as they were at the release the download button serves (the tag `v` plus the version in package.json), so the site never describes a feature nobody can download yet; a release's docs reach the site with the first deploy after it is tagged. `DOCS_REF` picks another git ref, and a local build without it reads the working tree. `site/markdown.js` renders the Markdown the docs use, with GitHub's heading anchors, so a link to a question works on both. A new doc must be added to `DOCS` in `content.js`, in reading order; the build stops if one is missing.
- **The Wispr Flow comparison** at `/wispr-flow-alternative/`, written in `content.js`. Every Wispr Flow fact there carries the date it was checked against Wispr's own pages; recheck before changing a word.
- **The info pages**, `/privacy/`, `/security/`, `/support/`, and `/terms/` (US-206), written in `content.js` as questions and short answers. The terms cover the website, murmur Pro, and support, and never limit the GPL-3.0 rights to the software. Change the `updated` date there with any change to privacy, security, or terms. The refund period is `REFUND_DAYS`, and `docs/pro.md` gives the same answer; a test holds the 2 together.
- **One header and footer** on every page, written by `build.js`. The header stays at the top while a page scrolls.
- **A 404 page** with the same header.
- **Short addresses.** `/pro` and `/pro/` forward for good (a 301) to `/docs/pro/` (LB, 2026-11-01). The list is `site/redirects.js`: the build checks each one lands on a page it built and writes them into `dist/_redirects`, which Pages applies, and the preview server answers the same way.
- **The download counters** (US-169, LB, 2026-11-15; US-194, LB, 2026-11-30). See their own section below.

The build checks every link on every page: one that points at a page or a question that does not exist stops it.

## Where it lives, and why

Here in `site/`, inside the murmur repo, decided 2026-09-26. The page reads the app's own `src/renderer/tokens.css`, paints with the app's own brush engine (`src/renderer/brush.ts`, stripped of its types by Node at build time), takes the belt colors from `shared/cosmetics.json`, draws its favicon and preview image with the same kit as the app icons (`scripts/lib/draw.js`), takes the version from `package.json`, and points at the stable release links from US-063. Keeping it in the repo means none of that can drift, and the design and header lints cover it too.

It is plain HTML, CSS, and 3 small scripts (`app.js` picks the download; `hero.js` is the hero; `ref.js`, on every page, carries a `?ref=` tag along, below) with no dependencies and no framework, plus one small Pages Function behind the download links (below). Besides `ref.js`, the docs and comparison pages ship no script of their own (Cloudflare adds one to pages that show an email address; see Security). Nothing here ever needs `npm install`; the build needs Node 22.13 or later.

## Build and preview

```
SITE_URL=https://murmurapp.app npm run site
node site/serve.js
```

That writes `site/dist/` and serves it at http://localhost:4870 (the port claimed for it in the port registry) with the same headers the host sends. Without `SITE_URL` it builds against a placeholder domain for local looks only; a deploy build (`SITE_DEPLOY=1`, or Cloudflare's own `CF_PAGES`) without it fails on purpose.

What the build fetches or copies, none of which is ever committed:

- **The display face.** Bricolage Grotesque (SIL Open Font License 1.1), the extra bold in its condensed widths, cut to the characters the page uses, from Google Fonts at build time, with its license beside it in `fonts/OFL.txt`. Offline (`SITE_OFFLINE=1`) or on a fetch failure the build carries on and the page uses system fonts.
- **The film.** One drop, copied from `FILM_DIR` (default `~/Projects/murmur-film/out`, outside the repo). Without it the page has no film section.
- **The support address.** `SUPPORT_EMAIL` adds it to the footer, the structured data, llms.txt, and the support and privacy pages. A deploy build stops without it, since the support page the App Store links to must carry contact information (IOS-026).

`SITE_OUT` writes the build somewhere other than `site/dist`; the tests use it, so running them never replaces a deploy build waiting there.

What the page says lives in `content.js`. The FAQ renders from it twice, as the visible answers and as FAQPage JSON-LD, so the two always match; facts that drift (price, OS minimums) carry their verified-on date there. An answer that names a doc (its `doc`) shows only when the docs the build reads have that doc, so a deploy from a release without it still builds; the iPhone answer, which links the iPhone doc, works this way.

## Hosting: Cloudflare Pages

Chosen by LB 2026-10-02. Vercel's Hobby plan is for non-commercial use only, and a site that sells murmur Pro is commercial (Vercel's fair use guidelines, checked 2026-10-02); Cloudflare Pages' free plan allows it, and the domain's DNS already lives at Cloudflare.

The project is deployed by direct upload from a Mac that has the film, so what was checked locally is exactly what ships:

```
git fetch --tags
SITE_URL=https://murmurapp.app SITE_DEPLOY=1 SUPPORT_EMAIL=support@murmurapp.app npm run site
npx wrangler pages deploy site/dist --project-name murmur --branch main
```

Run these from the repo root: wrangler takes the download counter from `functions/` in the folder it runs from, and its output says Compiled Worker successfully when it found it. Deployed from anywhere else, the download links still work through the fallback in `_redirects`, but nothing is counted.

The docs pages come from the tag of the version in package.json, and the download buttons serve GitHub's latest published release, so deploy a new version's site only after its release is published (not while it is a draft). Until then, a deploy from a branch that already carries the new version fails for want of its tag; set `DOCS_REF` to the published tag to deploy anyway.

The scripts, stylesheets, font, and film are kept in browsers for a year while the page itself is always fetched fresh, so the build stamps every reference to them with a fingerprint of the file. A new file gets a new address, and a test fails on any reference without one. Add a new file of this kind to `FINGERPRINTED_PATHS` in `site/headers.js` and to the stamp list in `site/build.js`.

`site/headers.js` is the one list of security headers: the build writes it into `dist/_headers`, which Pages applies to every response, and the preview server sends the same list.

## The download counters

Since US-194 (LB, 2026-11-30), the home page's download buttons and the 2 installer links on `/docs/download/` go to `https://murmurapp.app/dl/mac` and `https://murmurapp.app/dl/windows`. Those are answered by a separate Cloudflare Worker, `murmur-download-counter`, routed only on `murmurapp.app/dl` and `/dl/*` and kept outside this repo (LB's private projects repo, `daily-briefing/workers/download-counter`), so this site has no `/dl` page, route, or redirect; the build only skips the `/dl` links in its link check, and `robots.txt` keeps crawlers off `/dl/`. The Worker counts each click in a D1 database (the time, the platform, Cloudflare's country code, whether it was a person, our own browser, or a bot, and the `?ref=` tag, read the same way as below), never an IP address or user agent, sets no cookie on visitors (`/dl/me` sets 1, `dl_me`, on our own browsers), sends the same security headers as this site from its own copy of `headers.js` (US-197; its test compares the 2), and forwards to the newest release's installer that runs on every Mac or every PC. The privacy page and FAQ in `content.js` describe exactly that: change one, change the other. A local preview links the live `/dl`, since it has none of its own.

The tag travels with the visitor (US-195, LB, 2026-12-01). On a page opened with `?ref=`, `src/ref.js` copies the tag onto its `/dl` buttons and its links to other pages here (paths ending in `/`), so someone who lands on `/?ref=reddit`, reads the docs, and downloads from `/docs/download/` still counts as reddit. It changes only the links' addresses: nothing is stored on the visitor's computer, and a page opened without a tag is left as it is. It leaves alone links that already carry a tag, links within the page (`#download`), files, and every other site, and cleans a tag the way the Worker does. The Worker falls back to the page's tag when a link's own is empty.

The older counter below stays deployed, so `/download/` links already shared keep working and keep counting; nothing on the site links it any more.

The download buttons used to go through `/download/mac` and `/download/windows`, which count the click and forward (a 302) to the same GitHub release files the buttons always served (US-063's permanent names). Decided by LB 2026-11-15, so we can see how many people download murmur and which link sent them.

- **What a count is.** The day (UTC), the platform, and the ref tag: the link's own `?ref=reddit`, or the `?ref=` of the page on this site the button was on (read from the Referer a browser sends for a same-site click, so `murmurapp.app/?ref=reddit` works with no script on the page). Nothing else: no IP address, no user agent, no cookie on visitors. The user agent is read only to skip crawlers, chat link previews, and scripts; prefetches and HEAD requests are skipped too, and `robots.txt` keeps crawlers off `/download/`.
- **Our own clicks.** Opening `/download/me` sets 1 cookie, `murmur_owner` (HttpOnly, Secure, SameSite=Lax, sent only to `/download/`, 400 days, the most Chrome keeps one), and clicks from that browser are not counted. It is the only cookie the site ever sets, and only on a browser that opens that page.
- **It fails open.** The forward goes out at once and the count is written after it (`waitUntil`); a count that fails is dropped. With no store bound, the links still forward, uncounted.
- **Where it lives.** The logic is `site/download.js`; Cloudflare Pages runs it through `functions/download/[target].js`, which sits at the repo root because that is where `wrangler pages deploy` looks. Wrangler routes only `/download/*` to it, so every other request stays static. Pages applies neither `_headers` nor `_redirects` to a Function's responses, so `download.js` sends the security headers from `headers.js` itself, and `_redirects` carries a plain forward for each link as a fallback for a deploy without the function.
- **Where counts go.** A Workers KV namespace named `murmur-downloads`, bound to the Pages project as `DOWNLOADS` in the dashboard (HANDOFF.md), 1 key per click (`2026-11-15:mac:reddit:<random>`, the random part only so 2 clicks never share a key). KV over Workers Analytics Engine because KV keeps the counts for good, where Analytics Engine keeps 3 months, and KV reads back with your own wrangler login, where Analytics Engine needs an API token of its own. The free plan allows 1,000 KV writes a day (developers.cloudflare.com/kv/platform/limits, checked 2026-11-15); past that, a day's further clicks still download, uncounted.
- **Reading them.** `npm run site:downloads` prints clicks by day, by ref, and in all, each split into Mac and Windows; `-- --since 2026-11-01` starts at a day and `-- --json` prints JSON. It runs `wrangler kv key list --remote` under your Cloudflare login.
- **Locally.** `node site/serve.js` answers `/download/` with the same code and prints each count in the terminal. To run the real Function, `npx wrangler pages dev site/dist --kv DOWNLOADS --port 4871` from the repo root (port 4871 is claimed in the port registry); its counts stay on this machine.

## Security

- **HTTPS only, forever.** The whole `.app` ending is on the browsers' HSTS preload list with `includeSubDomains` (Chrome, Firefox, Safari and Edge ship it built in; hstspreload.org reports murmurapp.app's preloaded domain as `app`). Browsers refuse plain HTTP for murmurapp.app and every subdomain, and nothing here can change that, so any new subdomain must serve valid HTTPS from its first minute or it will not load at all. `site/headers.js` still sends `includeSubDomains` and `preload`, because scanners grade them.
- **Headers scanners can read.** Pages adds `Access-Control-Allow-Origin: *` to every response, so `headers.js` also sends `Access-Control-Expose-Headers` naming the security headers. Without it, a scanner that checks the site from its own web page (BrowserTotal) sees none of them and grades them missing (US-118).
- **security.txt.** The build writes `/.well-known/security.txt` (RFC 9116) from `site/security-txt.js`: security reports go to security@murmurapp.app (LB, 2026-10-31), forwarded by a Cloudflare Email Routing rule like support@. Its Expires date is 364 days after the build, so every deploy renews it; deploy again within 364 days of the last deploy, or it lapses.
- **Not in the repo:** Cloudflare's Email Address Obfuscation adds a small script (`/cdn-cgi/scripts/.../email-decode.min.js`) to pages that show an email address. It is served from the site's own domain, so the CSP allows it. It can be turned off in the Cloudflare dashboard (the zone's Email Address Obfuscation setting); LB decides.
- `site/headers.test.js` fails if a security header goes missing, the CSP allows inline or eval code, HSTS loses preload readiness, a header is not exposed, or security.txt changes contact or expiry.
- The full check: `node ~/.claude/skills/security-hardening/scripts/posture-check.mjs https://murmurapp.app --repo .` (LB's security-hardening skill).

After a deploy:

- `curl -sI https://murmurapp.app/` shows Content-Security-Policy, Strict-Transport-Security, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy, and Access-Control-Expose-Headers.
- `curl -s https://murmurapp.app/.well-known/security.txt` shows the Contact line and an Expires date about a year out.
- `curl -sI https://murmurapp.app/download/mac` shows a 302 whose Location is the GitHub `murmur-mac.dmg`, with Content-Security-Policy and Strict-Transport-Security, and no Set-Cookie.
- `dig +short TXT murmurapp.app` shows the SPF record, and `dig +short TXT _dmarc.murmurapp.app` shows `v=DMARC1; p=reject`.
- `/robots.txt`, `/sitemap.xml`, `/llms.txt`, and `/llms-full.txt` load; the JSON-LD on the home page, a doc, and the comparison passes validator.schema.org; the sitemap is submitted in Google Search Console.
