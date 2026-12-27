// SPDX-License-Identifier: GPL-3.0-only
// The six security headers (plus COOP) every response carries, in one
// place: build.js writes them into Cloudflare Pages' _headers file,
// serve.js sends them from the local preview, and the download counter
// (download.js) sends them itself, since Pages never applies _headers to
// a Function's responses (US-169). The /dl Worker, outside this repo,
// keeps a copy and its test compares the 2 (US-197): change both.
// headers.test.js holds a fingerprint of this list as a reminder. What
// is checked locally is what ships. No unsafe-inline anywhere: the page
// has no inline script or
// style attribute. blob: images are the visitor's own
// poster, made in the browser. The whole .app ending is HSTS preloaded,
// so murmurapp.app is HTTPS-only whatever this says; Strict-Transport-
// Security keeps includeSubDomains and preload because scanners grade
// them (site/README.md, Security). headers.test.js holds all of this.
const SECURITY_HEADERS = [
  [
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self'; media-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests"
  ],
  ['Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload'],
  ['X-Frame-Options', 'DENY'],
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'],
  ['Cross-Origin-Opener-Policy', 'same-origin']
]

// Pages answers every request with Access-Control-Allow-Origin: *, and a
// scanner that checks the site from its own web page (BrowserTotal) reads
// it with fetch(), which sees only a few basic headers unless the rest
// are exposed. Exposing the list above lets it see them instead of
// grading them missing; their values are public to any other request
// already (US-118).
const HEADERS = [
  ...SECURITY_HEADERS,
  ['Access-Control-Expose-Headers', SECURITY_HEADERS.map(([name]) => name).join(', ')]
]

// These files are only ever linked with a ?v= of their own content
// (build.js, fingerprint), so a change gets a new address and the old
// copy can live for a year. Scanners read anything shorter as no caching
// strategy (US-121). A file named here without a ?v= fails the site tests.
const LONG_CACHE = 'public, max-age=31536000, immutable'
const FINGERPRINTED_PATHS = [
  '/tokens.css',
  '/fonts.css',
  '/paint.css',
  '/styles.css',
  '/pill.css',
  '/pages.css',
  '/app.js',
  '/ref.js',
  '/hero.js',
  '/brush.js',
  '/fonts/*',
  '/film/*'
]

/**
 * Cloudflare Pages' _headers format: every path gets every header, and
 * rules that match the same path add together.
 */
function headersFile() {
  const everyPath = `/*\n${HEADERS.map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n`
  const longCache = FINGERPRINTED_PATHS.map((path) => `${path}\n  Cache-Control: ${LONG_CACHE}\n`).join('')
  return everyPath + longCache
}

module.exports = { FINGERPRINTED_PATHS, HEADERS, LONG_CACHE, SECURITY_HEADERS, headersFile }
