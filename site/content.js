// SPDX-License-Identifier: GPL-3.0-only
// Everything the page says that also feeds structured data. The FAQ
// renders twice from this one list, as visible answers and as FAQPage
// JSON-LD, so the two can never disagree. Facts that drift carry their
// verified-on date here, in the source, rather than on the page. The
// docs live on the site itself (US-092), so their links need the site's
// address: content(siteUrl) builds everything for one.

const REPO = 'https://github.com/lbwalton/murmur'
// The release files the download buttons forward to (US-169).
const { TARGETS } = require('./download')
// The Pro price lives in shared/pro.json, which the app's Get Pro button
// reads too, so the app and the site never disagree (US-107).
const PRO = require('../shared/pro.json')

// The founders window (LB, 2026-10-24): through December 31, 2026,
// murmur Pro is $39 on the website with the Stripe code FOUNDERS, which
// the checkout link fills in; then it is $49. Website only: the App Store
// price stays $49. A build made after the window drops every founders
// line, so the site is redeployed on January 1. It closes at midnight
// Pacific time, the end of December 31 where LB is.
// Decided 2026-11-15: everyone who buys Pro on the website before it
// closes is a founding member, with or without the code, and the 10%
// covers every future paid product the company makes.
// The code and the moment it closes live in shared/pro.json, which the
// app's Get Pro buttons read too (US-172).
const FOUNDERS = { price: 39, code: PRO.founders.code, ends: 'December 31, 2026', endsOn: '2026-12-31', closes: Date.parse(PRO.founders.closes) }

function content(site, { supportEmail = '', now = Date.now() } = {}) {
  const links = {
    site,
    repo: REPO,
    // US-063: permanent names that always serve the newest release. The
    // buttons go through the counter at /dl/<platform> instead (US-194,
    // site/download.js); structured data and llms.txt name the files
    // themselves.
    mac: TARGETS.mac,
    windows: TARGETS.windows,
    releases: `${REPO}/releases`,
    issues: `${REPO}/issues`,
    docs: `${site}/docs/`,
    doc: (name, anchor) => `${site}/docs/${name}/${anchor ? `#${anchor}` : ''}`,
    docSource: (name, ref = 'main') => `${REPO}/blob/${ref}/docs/${name}.md`,
    compare: `${site}/wispr-flow-alternative/`,
    privacy: `${site}/privacy/`,
    terms: `${site}/terms/`,
    windowsScreen: `${site}/docs/download/#what-does-windows-protected-your-pc-mean-when-i-install-murmur`,
    groqKeys: 'https://console.groq.com/keys',
    license: 'https://www.gnu.org/licenses/gpl-3.0.html'
  }

  // Verified 2026-09-26: the macOS 13 and Windows 10 minimums are Electron
  // 44's (electronjs.org breaking changes; the electron/electron README's
  // platform support), and murmur Pro is $49 on the live Stripe checkout.
  const foundersOpen = now < FOUNDERS.closes
  const checkout = foundersOpen ? `${PRO.buyUrl}?prefilled_promo_code=${FOUNDERS.code}` : PRO.buyUrl
  const facts = {
    macos: 'macOS 13 Ventura or later',
    windows: 'Windows 10 or later',
    proPrice: PRO.price,
    // null once the window closes, so nothing says it any more.
    founders: foundersOpen ? { ...FOUNDERS, buy: checkout } : null,
    // Where every checkout link points (US-172): the code filled in while
    // the window is open, the plain Payment Link after.
    checkout
  }

  const title = 'murmur: free, open source dictation app for Mac and Windows'
  const description =
    'Free, open source push-to-talk dictation for Mac and Windows. Hold a key, speak, and clean text lands at your cursor in any app. Bring your own key, no account.'

  // An answer is a list of pieces: plain strings, or { text, href } links.
  // The visible page renders the links; the JSON-LD and llms.txt use the
  // same words as plain text.
  const faq = [
    {
      q: 'What is murmur?',
      a: [
        'murmur is push-to-talk dictation for Mac and Windows. Hold your hotkey, speak, and release: murmur transcribes what you said, cleans it up, and types it at your cursor in whatever app you are using. A small waveform pill shows while you are live, and nothing records unless you are holding the key.'
      ]
    },
    {
      q: 'What does murmur cost?',
      a: [
        `The app is free, with every dictation feature included. Transcription runs on your own API key, so you pay your provider directly, and at Groq's rates typical use costs cents a month. murmur Pro is an optional one-time purchase of $${facts.proPrice} that adds provider profiles and early access to new conveniences, and it funds development. See `,
        { text: 'what Pro includes', href: links.doc('pro') },
        '.',
        ...(facts.founders
          ? [
              ` Through ${facts.founders.ends}, Pro is $${facts.founders.price} with the code ${facts.founders.code}. Everyone who buys Pro on the website by then is a founding member, with or without the code, and keeps 10% off every future paid product we make.`
            ]
          : [])
      ]
    },
    {
      q: 'Do I need an API key?',
      a: [
        'Yes. murmur is bring your own key: paste a ',
        { text: 'free key from Groq', href: links.groqKeys },
        ', the default, or a key from ',
        { text: 'any OpenAI-compatible provider', href: links.doc('providers') },
        ', including a server running on your own computer. The key is encrypted on your machine and sent only to that provider.'
      ]
    },
    {
      q: 'Which AI models can clean up my words?',
      a: [
        'Cleanup runs on Groq by default. With 1 OpenRouter key you can switch it to Claude, OpenAI, Gemini, Grok, or hundreds more, or you can run it on your own computer. ',
        { text: 'How to switch', href: links.doc('providers') },
        '.'
      ]
    },
    {
      q: 'Is my audio private?',
      a: [
        'Audio records only while you hold the hotkey, silence is trimmed on your computer, and the recording goes only to the provider you chose. Your history, stats, and settings stay on your machine. There is no murmur account, no murmur server, and no telemetry.'
      ]
    },
    {
      q: 'Which computers does murmur run on?',
      a: [
        `Macs running ${facts.macos}, with Apple silicon or Intel, from one download. PCs running ${facts.windows}, standard or ARM, from one installer. Installed copies keep themselves up to date.`
      ]
    },
    {
      // Shown only when the iPhone doc is on the site (doc, read by
      // build.js), since a deploy reads the docs at the release it serves.
      // Until Apple approves murmur, it says on its way, never a store link.
      q: 'Is there a murmur app for iPhone?',
      doc: 'iphone',
      a: [
        'It is on its way to the App Store. murmur for iPhone is a keyboard you talk to: tap the pill in any app, speak, and your words land where your cursor is, cleaned up. It is free, for iPhones running iOS 26 or later, and like murmur on the Mac and Windows, it runs on your own key and collects nothing. ',
        { text: 'How murmur works on iPhone', href: links.doc('iphone') },
        '.'
      ]
    },
    {
      q: 'Why does Windows warn me when I install murmur?',
      a: [
        "murmur's Windows installer is not signed yet, so Windows shows a blue Windows protected your PC screen for it, as it does for any unsigned app. Click More info, then Run anyway. ",
        { text: 'More about that screen', href: links.windowsScreen },
        '.'
      ]
    },
    {
      q: 'Is murmur an alternative to Wispr Flow?',
      a: [
        'Yes. murmur does the same core job: hold a key, speak, and clean text lands at your cursor in any app on Mac or Windows. It is free and open source, needs no account, and sends your audio only to the provider you choose, including a Whisper server on your own computer. Wispr Flow adds phone apps, team controls, and a meeting notetaker. ',
        { text: 'murmur and Wispr Flow side by side', href: links.compare },
        '.'
      ]
    },
    {
      q: 'Can murmur work offline?',
      a: [
        'Yes, with a local server. Point murmur at a Whisper server running on your own computer, such as Speaches, and your audio never leaves the machine, so dictation works without an internet connection. With a cloud provider like Groq, murmur needs a connection to reach it. ',
        { text: 'Running murmur against a local server', href: links.doc('providers', 'can-i-run-murmur-against-a-local-or-self-hosted-server') },
        '.'
      ]
    },
    {
      q: 'Is murmur open source?',
      a: [
        'Yes. murmur is licensed under GPL-3.0 and every line is ',
        { text: 'on GitHub', href: links.repo },
        '. Building it yourself needs Node and nothing else: no compilers and no build tools.'
      ]
    },
    {
      q: 'Where is the documentation?',
      a: [
        'Setup, every setting, providers, notes, transform, and troubleshooting are in ',
        { text: 'the docs', href: links.docs },
        ', written as answers to the questions people actually ask.'
      ]
    }
  ]

  return { links, facts, title, description, faq, compare: compare(links, facts), privacy: privacy(links, supportEmail), security: security(links, supportEmail), support: support(links, supportEmail), terms: terms(links, facts, supportEmail) }
}

/** The address as a link, or the issues page when the build has none. */
const ask = (links, supportEmail) => (supportEmail ? { text: supportEmail, href: `mailto:${supportEmail}` } : { text: 'open an issue on GitHub', href: links.issues })

// The privacy page the App Store listing links to (ios/prd.json IOS-026),
// for every murmur app. Each claim was checked against the code on the
// day in updated: the iPhone app names no address but the provider's, the
// keyboard no networking API (scripts/lib/keyboard-network.test.js), the
// desktop main process only the provider, GitHub's releases (src/main/
// updater.ts), and the provider list on GitHub (src/main/catalog.ts); the
// site's own policy allows nothing but its own files (site/headers.js),
// and its download counters keep only the time, the platform, the country
// and the ref, and set cookies only on a browser that opens /dl/me or
// /download/me: the /dl Worker the buttons use since US-194 (not in this
// repo; see the note in site/download.js) and site/download.js (US-169).
// A change to what the Worker keeps needs a change here.
function privacy(links, supportEmail) {
  return {
    title: 'Privacy: murmur collects nothing',
    description: 'The murmur apps have no server, no account, and no analytics. Your voice goes only to the provider you choose, with your own key. What leaves each device, and why.',
    h1: 'murmur collects nothing.',
    lede: 'murmur is made by Eze Media LLC, which runs no server for the apps and receives nothing from them on its own. Your voice goes only to the transcription provider you chose, under your own key. Here is what leaves your device, and why.',
    updated: '2026-12-01',
    summary: [
      ['What murmur collects.', ['Nothing from the apps. Your voice and words go only to the provider you chose, under your own key.']],
      ['How long records are kept.', ['Your history stays on your device for as long as you set. Purchase records are kept 10 years, and support email 3 years. Every period is listed below.']],
      ['Your rights.', ['You can see, correct, and delete what Eze Media LLC holds about you. Nothing is sold or shared.']],
      ['Cookies.', ['Visitors get none, so the site shows no cookie banner. The only cookies are ones we set on our own browsers, so our own downloads stay out of the download numbers.']]
    ],
    items: [
      {
        q: 'Does murmur collect my data?',
        a: [
          "No. murmur has no server, no account, no analytics, no ads, and no tracking, on Mac, Windows, or iPhone. Nothing you say or type reaches Eze Media LLC on its own. For the App Store's privacy label, the iPhone app answers Data Not Collected."
        ]
      },
      {
        q: 'Where does my voice go when I dictate?',
        a: [
          'To the transcription provider you chose (Groq unless you picked another), over an encrypted connection, under your own key, and only what you recorded while dictating. The one exception is an unencrypted http address you type yourself, which murmur refuses until you confirm it. The provider handles it under its own privacy terms, which you agreed to when you made your key. Pointed at a server on your own computer, your voice never leaves it. ',
          { text: 'Choosing a provider', href: links.doc('providers') },
          '.'
        ]
      },
      {
        q: 'What else leaves my device?',
        a: ['Only these, each because you asked for it or to keep the app working:'],
        points: [
          ['Cleanup.', ['With cleanup at Full and polish on, the words of a take go to your cleanup provider, the same one unless you chose a separate one. Transform sends the text you selected and what you asked for.']],
          ['Your dictionary.', ['The words in your dictionary go along with your takes as spelling hints for your providers.']],
          [
            'Note sorting.',
            ['With Sort into tasks and ideas on, the sentences of a note go to the provider you set for sorting (your cleanup provider on iPhone), which says which file each one belongs in.']
          ],
          ['Test connection.', ['It asks your provider for its list of models, with your key.']],
          [
            'Updates, on Mac and Windows.',
            ['murmur checks GitHub for an update every few hours, and right away when you click Check for updates, and reads its list of providers from GitHub. Nothing about you or your dictations is sent; GitHub sees the request as it would any web visit. Settings has a switch for each: Updates can be Automatic, Ask first, or Off, and Off makes no update request at all.']
          ],
          ['The iPhone keyboard.', ['The murmur keyboard sends nothing anywhere. It hands your take to the murmur app on the phone and types only the words you dictated.']],
          ['Your notes, if their folder syncs.', ['Notes are files in the folder you pick. If that folder syncs, like iCloud Drive or a synced vault, the sync service carries them under its own terms.']],
          [
            'Buying murmur Pro.',
            [
              "On iPhone, Apple handles the purchase and murmur reads the App Store's record of it on the phone. On Mac and Windows, Stripe handles the payment in your browser, and Eze Media LLC gets your email address and order from Stripe to send your license key, which murmur then checks offline, with no licensing server. Eze Media LLC may also email you about your purchase and any founding member perks, like a discount code when a new product launches. Its emails, your license key included, go through Resend, an email delivery service. To stop the purchase and perk emails, reply to one or write to ",
              ask(links, supportEmail),
              '.'
            ]
          ],
          ['Help you ask for.', ['A diagnostics report or log leaves only when you send it yourself, and an email to support comes with your address. Report this take shows you the whole email first, in your own mail app, and you can change or take out anything before you send it. Report a problem works the same way: it shows you everything first, with a screenshot of murmur\'s own window and never your whole screen, then opens it in your own browser as a GitHub issue, which anyone can read, or in your mail app. Nothing goes until you press Submit or Send there.']]
        ]
      },
      {
        q: 'What stays on my device?',
        a: [
          'Everything else: your history, settings, numbers, belts and paintings, recordings waiting to be retried, your dictionary apart from those hints, and your notes. Your keys stay encrypted by your system: on Mac and Windows with its secure storage, and on iPhone in the Keychain.'
        ]
      },
      {
        q: 'Is the microphone always on?',
        a: [
          "The microphone stays ready while murmur runs on Mac and Windows, so your first word is not cut off. The last 300 milliseconds are held in memory and constantly replaced. Nothing is saved or sent until you press your hotkey, and when you do, that short moment becomes the start of your take. To have no mic stream between takes, choose Open the mic only when I press under Settings, Microphone."
        ]
      },
      {
        // US-185. LB approved a draft of this answer 2026-11-22. Checking the
        // draft against the code then changed it: what Transform copies does
        // leave the device, Transform reads the selection when you finish
        // speaking, and Fix a word and the dictionary's hints are now named.
        // He said yes to that answer the same day, and to a line about the
        // key listener (src/main/hotkeys/index.ts). The line as he approved
        // it said murmur "only checks whether that key is part of one of
        // your shortcuts, and it never saves or sends a key"; the code also
        // acts on a plain Escape and saves the shortcut you set, so the last
        // 3 sentences say that. The first sentence changed with them: on its
        // own, only when you ask it to, would now mislead a reader who stops
        // there. He said yes to both later that day, and to deleting the 2
        // console lines that printed key codes while a shortcut was being
        // set (src/main/hotkeys/quiet.test.ts keeps them out). The answer
        // goes live with the first deploy after the release that ships
        // these 2 features.
        q: 'Does murmur look at what I type in other apps?',
        a: [
          'On Mac and Windows, murmur reads your text only when you ask it to, and it listens for key presses only to catch your shortcuts. Transform and Fix a word copy the text you selected when you use their shortcut. Transform sends it to your provider with what you asked for and keeps the original in your history unless you turn that off, and Fix a word saves the word and the spelling you type to your dictionary. Learn from my fixes, on a Mac, is off until you turn it on: with it on, after murmur types a take it looks at the active text box in the app in front, normally the box it just typed into, for up to 1 minute to see whether you fix a word. That stays on your Mac: it never reads a box your Mac marks as a password, the text it reads is never saved or sent, and it keeps only the pair of words you fixed, for as long as your history setting keeps words. That pair joins your dictionary only when you press Add. Words in your dictionary go along with your takes as spelling hints for your providers. To hear your shortcuts, murmur is told when a key goes down or comes up in any app. It checks only whether that key belongs to a shortcut, or is Escape, which cancels a hands-free take. Of the keys it hears, murmur saves only the shortcuts you set, and it sends none.'
        ]
      },
      {
        q: 'How long is each kind of record kept?',
        a: ['Each kind of record has a period or a plain rule:'],
        points: [
          ['Your history.', ['On your device, for as long as you set under Keep history, and you can clear it any time. Don\'t keep saves no words to disk: they stay in memory until you quit, and notes still land in your notes folder. A take that reached neither an app nor the clipboard keeps its recording so it can be retried, and the recording goes after 24 hours, the next time murmur runs. On Mac and Windows, saved words are encrypted on disk by default, under a key this device holds, so a copied history file or folder cannot be read elsewhere.']],
          ['Recordings waiting for a retry.', ['On your device, until the take succeeds or you discard it. With Keep history at 24 hours or Don\'t keep, they go after 24 hours, the next time murmur runs. At most 20 recordings wait at once, and the oldest go first.']],
          ['Purchase and license records.', ['10 years after purchase, for tax and business audits, then deleted. Stripe keeps its own copy under its own policy, and Apple does for iPhone purchases.']],
          ['Support email.', ['3 years after the last message, then cleared within about 30 days.']],
          ['A take you report.', ['90 days, then cleared within about 30 days. It becomes a test case only if you agree, rewritten without names or details.']],
          ['A problem you report.', ['By email, 90 days, then cleared within about 30 days. As a GitHub issue, it is public and stays on GitHub, under GitHub\'s terms, and you can edit it there.']]
        ]
      },
      {
        q: 'What rights do I have over my data?',
        a: [
          'You can ask Eze Media LLC what it holds about you, and have it corrected or deleted, wherever you live. That includes your rights under the GDPR in the EU and UK and the CCPA in California. Nothing is sold or shared, and no one is treated differently for asking. Write to ',
          ask(links, supportEmail),
          '.'
        ]
      },
      {
        q: 'How do I delete my data?',
        a: ['Clear all empties your history (in Settings under History on Mac and Windows, above your takes on iPhone). To remove everything murmur keeps:'],
        points: [
          ['Mac.', ['Quit murmur, move it to the Trash, and delete the folder Library/Application Support/murmur in your home folder.']],
          ['Windows.', ['Uninstall murmur, then delete the folder %APPDATA%\\murmur. Uninstalling keeps it, so a reinstall picks up where you left off.']],
          ['iPhone.', ['In murmur, tap the gear, then Provider and key, and tap Remove key for each key, since iOS keeps keys after an app is deleted. Then delete murmur.']],
          ['Your provider.', ['To have a provider delete what it keeps, ask the provider; murmur never had it.']],
          [
            'Eze Media LLC.',
            [
              'It keeps only what a purchase or an email gives it: for a Mac or Windows purchase, your email address, your order, and the license key it sent; for help, your email. It deletes them when you ask, unless the law requires keeping them. Its emails go through Resend, and the purchase and perk emails stop when you ask. Write to ',
              ask(links, supportEmail),
              '.'
            ]
          ]
        ]
      },
      {
        q: 'Does this website track me?',
        a: [
          'No. murmurapp.app counts clicks on its download buttons: how many, when, for Mac or Windows, from which country, and which link sent them (a tag like ?ref=reddit). It never records who: no IP address, no browser details, and no cookies on visitors. There is no analytics service and no script but its own. The only cookies are ones we set on our own browsers, so our own downloads stay out of the download numbers. Cloudflare hosts the site and handles each request as any web host does.'
        ]
      },
      {
        q: 'Who do I ask about privacy?',
        a: ['Eze Media LLC makes murmur. Write to ', ask(links, supportEmail), '. If any of this changes, this page changes first, with its date.']
      }
    ]
  }
}

// The 1 page to send a security reviewer (US-124). It says what murmur
// lacks as plainly as what it has. Claims were checked against the code
// on the day in updated: src/main/updater.ts, src/main/license.ts,
// src/renderer/audio/recorder.ts, site/headers.js, and site/download.js
// (with the /dl Worker it notes, US-194).
function security(links, supportEmail) {
  return {
    title: 'Security: how murmur handles your data',
    description: 'For security reviewers: what leaves the device, who processes it, how keys and updates are protected, what is signed, what murmur does not have, and how to report a problem.',
    h1: 'Security at murmur.',
    lede: 'The murmur apps have no server and no accounts, so there is no database of people to breach. This page answers what a security review usually asks, including what murmur does not have.',
    updated: '2026-12-01',
    items: [
      {
        q: 'What leaves the device, and where does it go?',
        a: [
          'The audio of a take goes to the transcription provider the person chose, and its words go to the cleanup provider they chose, under their own key. Connections are encrypted, unless someone types an unencrypted http address and confirms it after a warning. Nothing reaches Eze Media LLC on its own. The update check and the provider list come from GitHub. ',
          { text: 'The full list is on the privacy page', href: links.privacy },
          '.'
        ]
      },
      {
        q: 'Who processes the data?',
        a: [
          'Only the provider the person picks, under the terms they accepted when they made their key. Groq is the default, and any OpenAI-compatible service works, including a server on their own computer, where the audio never leaves it. ',
          { text: 'Choosing a provider', href: links.doc('providers') },
          '.'
        ]
      },
      {
        q: 'What is stored, and where?',
        a: [
          'History, settings, notes, and recordings waiting for a retry stay on the device. On Mac and Windows, the words in history are encrypted on disk by default, under a key held by the system\'s secure storage, and a switch beside Keep history turns that off. On iPhone, history stays in murmur\'s own storage, protected by the device. Notes stay plain files, and recordings and settings are protected by the device itself. Keep history sets how long they stay, down to not saving any words at all. Purchase records are kept by Eze Media LLC and Stripe, or by Apple on iPhone.'
        ]
      },
      {
        q: 'Is the microphone always on?',
        a: [
          'By default it stays ready while murmur runs on Mac and Windows, holding the last 300 milliseconds in memory so a first word is not cut off. Nothing is saved or sent until the hotkey is pressed. A setting closes the mic completely between takes, at the cost of a short wait on each press.'
        ]
      },
      {
        q: 'How are API keys stored?',
        a: [
          "Encrypted by the system: Electron's secure storage on Mac and Windows, and the Keychain on iPhone. Keys are never written to logs, and they go only to the address saved with them, or to wherever a provider redirects that address. murmur refuses a redirect to unencrypted http."
        ]
      },
      {
        q: 'How are updates and licenses checked?',
        a: [
          'On Mac and Windows, updates come from murmur\'s GitHub releases, and Settings can make them automatic, ask first, or turn them off. Each download is checked against the checksum published with the release, and on Mac against the app\'s signature too. Pro license keys are ed25519 signatures checked offline, with no licensing server. On a Mac, an update already downloaded still installs if updates are turned off afterward.'
        ]
      },
      {
        q: 'What is signed on each platform?',
        a: ['The Mac and iPhone apps are. The Windows installer is not:'],
        points: [
          ['Mac.', ['Signed with an Apple Developer ID and notarized by Apple.']],
          ['iPhone.', ['Signed and distributed through the App Store once it is listed there.']],
          [
            'Windows.',
            [
              'Not code signed yet, so Windows shows a warning on install, and Smart App Control blocks it on PCs that have it on. ',
              { text: 'What to do about the warning', href: links.doc('download') },
              '.'
            ]
          ]
        ]
      },
      {
        q: 'What certifications does murmur have?',
        a: [
          'None. murmur has no SOC 2 report, no ISO 27001 certificate, and has had no independent penetration test. With no server, most of what those cover does not apply, but they are not a claim murmur can make. What you can do instead is read the code: it is public under GPL-3.0 on ',
          { text: 'GitHub', href: links.repo },
          '.'
        ]
      },
      {
        q: 'What about HIPAA and similar rules?',
        a: [
          'They depend on the provider a person picks, since that is who handles the audio and text. The apps send nothing to Eze Media LLC, so it does not sign a business associate agreement. A team with those duties should use a provider that signs one, or a server of its own.'
        ]
      },
      {
        q: 'How is this website protected?',
        a: [
          'It is static apart from the download links, which count each click (when, Mac or Windows, the country, and which link sent it, never who) and forward to the file on GitHub. Visitors get no cookies, and there is no analytics service and no script but its own, under a strict content security policy. Checked 2026-11-05: A+ from Mozilla Observatory, Qualys SSL Labs, and securityheaders.com. A weekly check watches the live site.'
        ]
      },
      {
        q: 'How do I report a security problem?',
        a: [
          'Email ',
          { text: 'security@murmurapp.app', href: 'mailto:security@murmurapp.app' },
          '. You get a reply within 3 business days. The address is also in ',
          { text: 'security.txt', href: `${links.site}/.well-known/security.txt` },
          ', and ',
          { text: 'the security policy', href: `${links.repo}/blob/main/SECURITY.md` },
          ' says what is in scope.'
        ]
      }
    ]
  }
}

// The terms of service (US-206). The checkout tells buyers murmur Pro comes
// "in accordance with their terms", so this is the page it means. 3 rules
// for a change here:
// - The Mac and Windows apps are GPL-3.0, which lets no one add limits to
//   it, so these terms cover the site, Pro and support, never the right to
//   run, change or share the software.
// - The refund is LB's rule of 2026-10-19 (US-108): a full refund within 30
//   days, with a valid order. docs/pro.md gives the same answer. Link's own
//   refund route is separate, and turns down a change of mind.
// - What the app costs is said as of today, never as a promise for good.
// Checked 2026-12-25: who sells Pro on the website, the receipts, the
// statement line and Link's own refund route (docs.stripe.com/payments/
// managed-payments/how-it-works, link.com/terms, and the live checkout,
// which reads Sold through Link); and that Apple's standard agreement covers
// an App Store app with none of its own (the stdeula page linked below).
const REFUND_DAYS = 30
function terms(links, facts, supportEmail) {
  return {
    title: 'Terms of service: murmur',
    description: `The terms for murmurapp.app, murmur Pro, and support, in plain words: what you get, the ${REFUND_DAYS}-day refund, the open source license, and what we are responsible for.`,
    h1: 'Terms of service.',
    lede: 'These are the terms between you and Eze Media LLC, the company that makes murmur, for this website, murmur Pro, and support. "We" means Eze Media LLC.',
    updated: '2026-12-25',
    summary: [
      ['The app.', ['The Mac and Windows apps are free today, and open source under GPL-3.0. Nothing here limits the rights that license gives you.']],
      ['murmur Pro.', [`An optional one-time purchase of $${facts.proPrice}. It is not a subscription.`]],
      ['Refunds.', [`A full refund within ${REFUND_DAYS} days of buying Pro on the website.`]],
      ['Your words.', ['They are yours. The apps never send them to us on their own.']]
    ],
    items: [
      {
        q: 'What do these terms cover?',
        a: [
          'This website, murmur Pro, and the help we give. By using the website, buying murmur Pro, or asking for support, you agree to them. The apps themselves come under their own licenses, described next, and what happens to your data is on ',
          { text: 'the privacy page', href: links.privacy },
          '.'
        ]
      },
      {
        q: 'What license do the murmur apps come with?',
        a: ['It depends on the device. If these terms and an app\'s license ever disagree about the app, the license wins:'],
        points: [
          [
            'Mac and Windows.',
            [
              'The apps are free software under the ',
              { text: 'GNU General Public License, version 3', href: links.license },
              '. You can run them for any purpose, read the source, change it, and share it under that license. Nothing in these terms limits those rights.'
            ]
          ],
          [
            'iPhone.',
            [
              'Once murmur is listed on the App Store, a copy from there comes under ',
              { text: "Apple's standard license agreement", href: 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/' },
              '.'
            ]
          ],
          [
            'Code by others.',
            ['The open source parts inside the Mac and Windows apps keep their own licenses. ', { text: 'The third-party notices', href: `${links.repo}/blob/main/THIRD-PARTY-NOTICES.md` }, ' list the packages we add, and Electron, which the apps are built on, carries its own.']
          ]
        ]
      },
      {
        q: 'What does murmur cost?',
        a: [
          `The app is free today. murmur Pro is an optional one-time purchase of $${facts.proPrice}, plus any tax, which the checkout shows before you pay. Your transcription provider is a separate company, and it may charge you for what you use on your own key. If we offer another paid product later, it will have its own price and terms, and buying it will be your choice.`
        ]
      },
      {
        q: 'What do I get when I buy murmur Pro?',
        a: [
          'Bought on the website, you get a license key for Mac and Windows, sent to the email address you pay with, that turns on the Pro features. ',
          { text: 'What Pro includes', href: links.doc('pro') },
          ' is listed in the docs. The details:'
        ],
        points: [
          ['No subscription.', ['You pay once, and nothing renews.']],
          ['Your devices.', ['A single purchase covers murmur on your own Mac, Windows, and iPhone devices, wherever the app is available for them. A license key does not work on iPhone, so to add your other device, email us with your order id: we send an App Store code for the iPhone, or a key for the computer. The key is for you: please do not share, post, or resell it.']],
          ['It keeps working.', ['The app checks the key on your computer, with no licensing server, so it does not stop working if our website goes away.']],
          ['A lost key.', ['Write to us with your order id or receipt and we send a new one at no cost, for as long as we keep the purchase record, which is 10 years.']],
          ['Founding members.', ['If your purchase made you a founding member, you keep 10% off every future paid product we make.']]
        ]
      },
      {
        q: 'Who takes my payment?',
        a: [
          'On the website, the checkout is run by Stripe and the purchase is sold through Link, a Stripe company. Your receipt comes from Link, your statement shows LINK.COM, and ',
          { text: "Link's terms", href: 'https://link.com/terms' },
          ' also apply to the payment. On iPhone, Apple takes the payment under its own terms. To buy, you must be old enough to make a contract where you live, or have a parent or guardian buy it for you.'
        ]
      },
      {
        q: 'Can I get a refund?',
        a: [`Yes. You can get a full refund within ${REFUND_DAYS} days of buying murmur Pro on the website:`],
        points: [
          ['How to ask.', [...(supportEmail ? ['Email ', ask(links, supportEmail)] : ['Email support']), ` with your order id or receipt. The ${REFUND_DAYS}-day refund comes from us, so ask us for it.`]],
          [
            'Through Link.',
            ['For a problem with the payment itself, you can also ask ', { text: "Link's support", href: 'https://support.link.com/topics/sold-through-link' }, ', which decides under its own refund policy.']
          ],
          ['Bought in the App Store.', ['Apple handles those refunds. Ask at ', { text: 'reportaproblem.apple.com', href: 'https://reportaproblem.apple.com' }, '.']],
          ['After a refund.', ['Your murmur Pro purchase ends and the key is no longer yours to use, so please remove it: in Settings, under murmur Pro, click Deactivate, then Forget key. If you were a founding member, that and its 10% off end too. The free app is still yours to use.']],
          ['Your legal rights.', ['If the law where you live gives you more time or other rights, you keep them.']]
        ]
      },
      {
        q: 'What am I responsible for?',
        a: ['A few things only you can take care of:'],
        points: [
          ['Your provider.', ['You choose the transcription provider, and its terms, limits, and charges are between you and it. Keep your API key private.']],
          ['What you record.', ['If other people can be heard, make sure you have any permission the law asks for.']],
          ['Checking the text.', ['Speech recognition and cleanup make mistakes. Read the text before you send it or rely on it, above all for anything medical, legal, financial, or about safety.']],
          [
            'This website.',
            ['Please do not attack it, overload it, or use it to harm anyone. Good faith security research is welcome: ', { text: 'the security policy', href: `${links.repo}/blob/main/SECURITY.md` }, ' says what is in scope and how to report a problem.']
          ]
        ]
      },
      {
        q: 'Who owns what I dictate?',
        a: [
          'You do. We claim no rights in your recordings, your words, or your notes, and the apps never send them to us on their own. If you send us something to get help, we use it as ',
          { text: 'the privacy page', href: links.privacy },
          ' says.'
        ]
      },
      {
        q: 'Is there a warranty, and what if something goes wrong?',
        a: ['Please read this part closely:'],
        points: [
          [
            'No warranty.',
            [
              'To the extent the law allows, the website, murmur Pro, and our support are provided as is, with no warranty of any kind, express or implied, including any implied warranty of merchantability, fitness for a particular purpose, or non-infringement. We do not promise that they will always work or be free of mistakes.'
            ]
          ],
          ['The apps.', ["The apps' own licenses have their own warranty and liability terms, and those apply to the apps."]],
          [
            'A limit on what we owe.',
            [
              'To the extent the law allows, Eze Media LLC is not liable for indirect, incidental, special, or consequential losses, or for lost data, profits, or business. The most we owe you for everything these terms cover is the amount you paid for murmur Pro.'
            ]
          ],
          ['What this does not change.', [`Some places do not allow these limits, so they may not all apply to you. Nothing here takes away rights the law gives you as a consumer, or the ${REFUND_DAYS}-day refund.`]]
        ]
      },
      {
        q: 'Which law applies to these terms?',
        a: [
          "The law of the State of California, where Eze Media LLC is registered, without its rules on choosing another place's law. If you are a consumer, you also keep any protection the law where you live gives you."
        ]
      },
      {
        q: 'Can these terms change?',
        a: [
          'Yes. When they do, this page changes, with the new date at the bottom, and the new terms apply from that date on. A purchase you already made keeps the terms from the day you bought it. Every earlier version stays public in ',
          { text: "murmur's source code", href: links.repo },
          '.'
        ]
      },
      {
        q: 'Who do I ask about these terms?',
        a: ['Eze Media LLC makes murmur. ', ...(supportEmail ? ['Write to ', ask(links, supportEmail)] : ['Please ', ask(links, supportEmail)]), '. If a part of these terms turns out not to be valid, the rest still applies.']
      }
    ]
  }
}

// The support page the App Store listing links to (ios/prd.json IOS-026).
// Apple requires that it leads to real contact information, so a deploy
// build refuses to run without the support address (site/build.js).
function support(links, supportEmail) {
  return {
    title: 'Support: get help with murmur',
    description: 'How to get help with murmur on Mac, Windows, or iPhone: email support, read the docs and troubleshooting, or report a bug on GitHub.',
    h1: 'Get help with murmur.',
    lede: 'Most answers are in the docs. When they are not, write, and a person answers.',
    items: [
      {
        q: 'How do I get help with murmur?',
        a: supportEmail
          ? ['Email ', ask(links, supportEmail), ' from any device. Say which device you use (Mac, Windows, or iPhone), which version of murmur, what you did, and what happened.']
          : ['Please ', ask(links, supportEmail), ': say which device you use, which version of murmur, what you did, and what happened.']
      },
      {
        q: 'Where are the answers to common problems?',
        a: [
          { text: 'Troubleshooting', href: links.doc('troubleshooting') },
          ' covers dictation that does not land, keys, permissions, and providers, and ',
          { text: 'the docs', href: links.docs },
          ' answer every setting.'
        ]
      },
      {
        q: 'How do I send a diagnostics report?',
        a: [
          'On iPhone, open murmur, tap the gear, then Diagnostics, and tap Save report. On Mac and Windows, open Settings, System, Diagnostics, and click Save report. Either way you get one plain text file to read before you share it: it never holds your words or your key, and nothing is sent until you send it. ',
          { text: 'What a report holds', href: links.doc('troubleshooting') },
          '.'
        ]
      },
      {
        q: 'How do I report a bug or ask for a feature?',
        a: ['Open an issue on ', { text: "murmur's GitHub", href: links.issues }, ', or email if you would rather not.']
      },
      {
        q: 'How do I get murmur Pro on my other device?',
        // The Pro doc as a whole: a deploy reads the docs at the release it
        // serves, which may not have this question's heading yet.
        a: [
          'One purchase covers Mac, Windows, and iPhone: email ',
          ask(links, supportEmail),
          ' with your order id, and you get a license key for the computer or a free App Store code for the iPhone. ',
          { text: 'About murmur Pro', href: links.doc('pro') },
          '.'
        ]
      }
    ]
  }
}

// The docs in the order a newcomer reads them, with the short name each
// gets in the docs list and, where the doc's first paragraph is not a
// summary, the description search results show. Every file in docs/
// must be here.
const DOCS = [
  [
    'quickstart',
    'Quickstart',
    'Install murmur and make your first dictation in about five minutes: download it, paste a free Groq key, grant permissions, pick a hotkey, and speak.'
  ],
  [
    'download',
    'Download and install',
    'Download murmur for Mac or Windows, install it, get past the Windows protected your PC screen, and check which Macs and PCs murmur runs on.'
  ],
  [
    'iphone',
    'murmur on iPhone',
    'murmur on iPhone: add the murmur keyboard, talk in any app, keep notes by voice, and set up your key, cleanup, sessions, belts, and murmur Pro.'
  ],
  [
    'settings',
    'Settings',
    'Every murmur setting explained: hotkeys, hold to talk or toggle, insert modes, formatting levels, Smart lists, Apply corrections, the dictionary, history, sounds, and more.'
  ],
  [
    'microphone',
    'Microphone',
    'Choose the microphone murmur listens to, and how murmur follows your default mic after a display wakes, a dock reconnects, or a mic is unplugged.'
  ],
  [
    'providers',
    'Providers',
    'Connect murmur to Groq, OpenAI, Mistral, a local Whisper server, or Claude through OpenRouter: base URLs, keys, models, costs, and fixes.'
  ],
  ['notes', 'Notes'],
  ['transform', 'Transform'],
  ['journey', 'The journey'],
  ['pro', 'murmur Pro'],
  [
    'troubleshooting',
    'Troubleshooting',
    'Fix murmur problems fast: send diagnostics, retry a failed dictation, and get the microphone back when murmur hears nothing or stops after sleep.'
  ]
]

// The Wispr Flow comparison (US-092). Every claim about Wispr Flow comes
// from Wispr's own pages, checked 2026-10-03 (the sources list below):
// wisprflow.ai/pricing for the plans, prices, the free plan's weekly
// words, and which tier carries team billing, single sign-on, and the
// HIPAA agreement, and Wispr's help center ("What is Flow?") for the
// platforms, the account, and transcription needing an internet
// connection. That its source is not public is the absence of any
// published source, not a claim of Wispr's. Recheck
// them before changing a word here. murmur's side comes from facts above
// and docs/providers.md.
function compare(links, facts) {
  return {
    checked: '2026-10-03',
    title: 'An open source Wispr Flow alternative for Mac and Windows: murmur',
    description:
      'A free, open source Wispr Flow alternative: push-to-talk dictation for Mac and Windows with no account, no subscription, and your choice of speech provider.',
    h1: 'An open source alternative to Wispr Flow',
    answer:
      'murmur does the same core job as Wispr Flow: hold a key, speak, and clean text lands at your cursor in any app on Mac or Windows. The difference is who holds the keys. murmur is free and open source, needs no account, and sends your audio only to the speech provider you choose, including a Whisper server on your own computer that works with no internet at all.',
    rows: [
      ['Price', `Free, with every dictation feature. murmur Pro is an optional one-time purchase of $${facts.proPrice}.`, 'Free plan with 2,000 words a week on desktop. Pro is $15 a month, or $12 a month billed yearly.'],
      ['Paying for speech', "You pay your provider directly, on your own key. Groq's free tier charges nothing, and paid use typically costs cents a month.", 'Included in your plan.'],
      ['Source code', 'Open source under GPL-3.0. Every line is on GitHub.', 'Not public.'],
      ['Who transcribes your speech', 'The provider you pick: Groq, OpenAI, Mistral, any OpenAI-compatible service, or a Whisper server on your own computer.', 'Flow itself, over the internet.'],
      ['Without internet', 'Works, with a local Whisper server such as Speaches.', 'Transcription needs an internet connection.'],
      ['Account', 'None.', 'Required: Google, Apple, Microsoft, single sign-on, or email.'],
      ['Platforms', 'Mac (macOS 13 or later) and Windows (10 or later).', 'Mac, Windows, iPhone, and Android.'],
      ['Weekly limits', "None from murmur. Your provider's rate limits apply.", 'On the free plan, 2,000 words a week on desktop and 1,000 on mobile; unlimited on Pro.']
    ],
    why: [
      ['Your setup is yours.', 'Your key, your provider, your model. Switch providers in a minute, or run speech on your own computer.'],
      ['Private by design.', 'Nothing records unless you hold the key. History, stats, and settings stay on your computer. There is no murmur account, no murmur server, and no telemetry.'],
      ['No subscription.', 'The app is free and complete. Pro is a one-time purchase that funds development.'],
      ['Open source.', 'Read, build, or change every line. GPL-3.0 keeps it open for good.'],
      ['A dictation is never lost.', 'If the cleanup model errors or misbehaves, murmur types the plain transcript instead.']
    ],
    better: [
      ['You dictate on your phone.', 'Wispr Flow has iPhone and Android apps. murmur runs on Mac and Windows; an iPhone app is planned.'],
      ['Your team needs central controls.', 'Wispr Flow Pro adds central billing and user management, higher tiers add single sign-on and admin controls, and every plan offers HIPAA-ready dictation with a signed agreement.'],
      ['You want meeting notes.', 'Wispr Flow includes a Notetaker for meetings.'],
      ['You never want to touch an API key.', 'Wispr Flow bundles speech into its plans. murmur asks for a key once, in the setup wizard.']
    ],
    steps: [
      ['Download murmur', ' for Mac or Windows. A setup wizard opens on first launch.', links.doc('download')],
      ['Get a free Groq key', ' at console.groq.com/keys and paste it into the wizard.', links.doc('providers')],
      ['Grant permissions.', ' On a Mac: Microphone, Accessibility, and Input Monitoring; the wizard links each one.', null],
      ['Pick your hotkey.', ' Quit Wispr Flow first, or choose a different key, so only one app answers it.', null],
      ['Bring your words.', ' Add your names and jargon under Settings, Dictionary.', links.doc('settings')]
    ],
    faq: [
      {
        q: 'Is murmur a free Wispr Flow alternative?',
        a: [
          `Yes. The murmur app is free with every dictation feature and no weekly word limit. You pay your speech provider directly on your own key, and Groq's free tier charges nothing. murmur Pro is an optional one-time purchase of $${facts.proPrice}.`
        ]
      },
      {
        q: 'Does murmur work offline, like a local Whisper app?',
        a: [
          'Yes, when you run speech on your own computer. Point murmur at a local Whisper server such as Speaches and your audio never leaves the machine. ',
          { text: 'How to set up a local server', href: links.doc('providers', 'can-i-run-murmur-against-a-local-or-self-hosted-server') },
          '.'
        ]
      },
      {
        q: 'Which speech model does murmur use?',
        a: [
          "By default, OpenAI's Whisper (whisper-large-v3-turbo) running on Groq, which is fast and inexpensive. You can pick whisper-large-v3 for the highest accuracy, or any model your provider offers. ",
          { text: 'Providers and models', href: links.doc('providers') },
          '.'
        ]
      },
      {
        q: 'Can I use murmur on my phone?',
        a: ['Not yet. murmur runs on Mac and Windows. An iPhone app is planned as its own phase.']
      },
      {
        q: 'Is Whispr Flow the same as Wispr Flow?',
        a: ['Yes. People often search for Whispr Flow or Whisper Flow; the app is Wispr Flow, made by Wispr. murmur is a separate, open source project and is not affiliated with Wispr.']
      }
    ],
    sources: [
      ['Wispr Flow pricing', 'https://wisprflow.ai/pricing'],
      ['What is Flow? (Wispr help center)', 'https://docs.wisprflow.ai/articles/2772472373-what-is-flow']
    ]
  }
}

module.exports = { content, DOCS, REFUND_DAYS }
