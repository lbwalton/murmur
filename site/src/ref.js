// SPDX-License-Identifier: GPL-3.0-only
// Carries a page's ?ref= tag (like ?ref=reddit) onto its download buttons
// and its links to other murmurapp.app pages, so a download still counts
// for the link that brought the visitor after they read a few pages first
// (US-195). The tag rides only in the address: nothing is stored on the
// visitor's computer, and a page opened without a tag is left as it is.
// The /dl counter cleans a tag the same way (cleanRef in its Worker).
;(function (exports) {
  var SITE_HOST = 'murmurapp.app'

  /** A tag as the counter keeps it: lowercase letters, digits, dots,
   *  dashes, and underscores, at most 40, or null when nothing is left. */
  function cleanRef(raw) {
    if (typeof raw !== 'string') return null
    var ref = raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .slice(0, 40)
      .replace(/^[-.]+|[-.]+$/g, '')
    return ref || null
  }

  /** The href a link should carry on a page opened with this tag, or null
   *  to leave it alone: links off the site, links to files, links that
   *  already name a tag, and links within the page itself (#download). */
  function carry(href, pageHref, ref) {
    if (!href || !ref || href.charAt(0) === '#') return null
    var page = new URL(pageHref)
    var url
    try {
      url = new URL(href, page)
    } catch (e) {
      return null
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (url.hostname !== page.hostname && url.hostname !== SITE_HOST) return null
    var path = url.pathname
    var counter = path === '/dl' || path.indexOf('/dl/') === 0
    if (!counter && path.charAt(path.length - 1) !== '/') return null
    if (url.searchParams.has('ref')) return null
    // A link to this same page keeps the page's whole address, so the
    // browser scrolls to the spot instead of loading the page again.
    if (url.pathname === page.pathname && url.hostname === page.hostname && url.search === '') url.search = page.search
    else url.searchParams.set('ref', ref)
    // Always the full address: a bare path starting with // would read as
    // another host.
    return url.href
  }

  exports.cleanRef = cleanRef
  exports.carry = carry

  if (typeof document === 'undefined' || typeof location === 'undefined') return
  var ref = cleanRef(new URL(location.href).searchParams.get('ref'))
  if (!ref) return
  var links = document.querySelectorAll('a[href]')
  for (var i = 0; i < links.length; i++) {
    var next = carry(links[i].getAttribute('href'), location.href, ref)
    if (next) links[i].setAttribute('href', next)
  }
})(typeof module === 'object' && module.exports ? module.exports : {})
