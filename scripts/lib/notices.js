// SPDX-License-Identifier: GPL-3.0-only
// The notices for the code by others that murmur ships (US-207): what
// THIRD-PARTY-NOTICES.md says, and the licenses folder inside the packaged
// app. scripts/gen-notices.js writes the first; scripts/after-pack.js
// writes the second, and stops a build whose notices are out of date.
// Dev-only tooling (electron-builder, vitest, vite) never ships and is
// deliberately excluded.
const { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync } = require('node:fs')
const { join, relative } = require('node:path')
const { resolveFrom, runtimeModules } = require('./packed-modules')

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
const ownText = (file) => readFileSync(join(__dirname, 'notices', file), 'utf8')

// Bundled into out/ by the build, so they are devDependencies.
const RENDERER = ['react', 'react-dom']

/** The folder of every package that ships: the runtime dependencies, as
 *  Node resolves them (electron-updater has its own semver, a newer one
 *  than the top one), the renderer's libraries, and Electron. Electron is
 *  a leaf: what ships is its prebuilt binary, not its npm dependencies,
 *  which are download tooling that never enters a build. */
function shippedPackages(root) {
  const found = new Set(runtimeModules(root).map((path) => join(root, path)))
  const visit = (from, name) => {
    const dir = resolveFrom(root, from, name)
    if (!dir) throw new Error(`${name} is not installed; run npm ci`)
    if (found.has(dir)) return
    found.add(dir)
    if (name !== 'electron') for (const dep of Object.keys(readJson(join(dir, 'package.json')).dependencies ?? {})) visit(dir, dep)
  }
  for (const name of [...RENDERER, 'electron']) visit(root, name)
  return [...found]
}

// Packages published without a license file, by name and version, so a new
// version is looked at again. lazy-val's package.json says MIT and names
// its author; neither the package nor its repository has the text (checked
// 2026-12-26), so this is the standard one with that name.
const NO_FILE = { 'lazy-val 1.0.5': 'lazy-val.txt' }
const LICENSE_NAMES = ['license', 'license.md', 'license.txt', 'license-mit.txt']

/** A package's own license text. Any case, since ms names its file
 *  license.md, and LF endings, as git stores the notices. */
function licenseTextFor(dir, meta) {
  const files = readdirSync(dir)
  for (const name of LICENSE_NAMES) {
    const file = files.find((entry) => entry.toLowerCase() === name)
    if (file) return readFileSync(join(dir, file), 'utf8').replaceAll('\r\n', '\n')
  }
  const known = NO_FILE[`${meta.name} ${meta.version}`]
  if (known) return ownText(known)
  throw new Error(`${meta.name} ${meta.version} (${relative(process.cwd(), dir)}) has no license file; add its text to scripts/lib/notices.js`)
}

// Code that ships inside a package, inside Electron, or beside the app,
// without its license next to it. Texts live in scripts/lib/notices/.
// Mantle and ReactiveObjC were taken 2026-12-25 from the revisions Electron
// 44.9.3 pins (its DEPS file): 2a8e2123 and 74ab5bac. Electron's third Mac
// framework, Squirrel, is in Chromium's list. Recheck when Electron's major
// version moves. elevate.exe is added by electron-builder after the
// after-pack hook (nsisUtil.js, CopyElevateHelper); its text is the one its
// author's release carries, checked 2026-12-26.
const INSIDE = [
  {
    name: 'libuiohook',
    license: 'LGPL-3.0-or-later',
    homepage: 'https://github.com/kwhat/libuiohook',
    note: "Copyright (C) 2006-2023 Alexander Barker. Compiled into uiohook-napi, with\nuiohook-napi's own changes; it hears murmur's shortcuts. The changed source is\nin the uiohook-napi npm package and at https://github.com/SnosMe/uiohook-napi.\nThe LGPL adds to the GNU GPL version 3, which is murmur's own LICENSE.",
    file: 'lgpl-3.0.txt'
  },
  { name: 'Mantle', license: 'MIT, with parts under a BSD license', homepage: 'https://github.com/Mantle/Mantle', note: 'Ships inside Electron on the Mac.', file: 'mantle.txt' },
  { name: 'ReactiveObjC', license: 'MIT', homepage: 'https://github.com/ReactiveCocoa/ReactiveObjC', note: 'Ships inside Electron on the Mac.', file: 'reactiveobjc.txt' },
  { name: 'elevate', license: 'BSD-2-Clause', homepage: 'https://code.kliu.org/misc/elevate/', note: 'Ships beside murmur on Windows, as resources\\elevate.exe. It asks Windows for\npermission when an update needs it.', file: 'elevate.txt' },
  {
    name: 'Bricolage Grotesque (font)',
    license: 'SIL Open Font License 1.1',
    homepage: 'https://github.com/ateliertriay/bricolage',
    note: 'Fetched at build time (scripts/lib/display-face.js) and used only to set the\nrank on the share card.',
    file: 'bricolage-grotesque.txt'
  }
]

const fenced = (text) => '```\n' + text.trim() + '\n```'

/** The whole of THIRD-PARTY-NOTICES.md, from what is installed at root. */
function thirdPartyNotices(root) {
  const sections = new Map()
  for (const dir of shippedPackages(root)) {
    const meta = readJson(join(dir, 'package.json'))
    const title = `${meta.name} ${meta.version}`
    sections.set(title, [`## ${title}`, '', `License: ${meta.license ?? 'see text below'}`, ...(meta.homepage ? [`Homepage: ${meta.homepage}`] : []), '', fenced(licenseTextFor(dir, meta)), ''].join('\n'))
  }
  const packages = [...sections.keys()].sort().map((title) => sections.get(title))
  const inside = INSIDE.map(({ name, license, homepage, note, file }) =>
    [`## ${name}`, '', `License: ${license}`, `Homepage: ${homepage}`, '', note, '', fenced(ownText(file)), ''].join('\n')
  )
  const text = [
    '# Third-party notices',
    '',
    'murmur is GPL-3.0-only (see LICENSE). Builds additionally contain the',
    'following third-party software, reproduced here with their licenses.',
    'Electron is built on Chromium, Node.js, FFmpeg and hundreds of smaller',
    'projects: their licenses are in LICENSES.chromium.html, in the licenses',
    'folder of the installed app (Open source notices, at the foot of its',
    'window, opens it).',
    'Generated by scripts/gen-notices.js; regenerate after dependency bumps.',
    '',
    [...packages, ...inside].join('\n')
  ].join('\n')
  return { text, count: packages.length + inside.length }
}

/** Throws when THIRD-PARTY-NOTICES.md is behind what is installed. */
function checkNotices(root) {
  if (readFileSync(join(root, 'THIRD-PARTY-NOTICES.md'), 'utf8') !== thirdPartyNotices(root).text) {
    throw new Error('THIRD-PARTY-NOTICES.md does not match what is installed. Run npm run notices, commit it, then build again.')
  }
}

// What the licenses folder in every packaged app holds. The names end in
// .txt so a double click opens them on a Mac and on Windows.
const NOTICE_FILES = ['LICENSE.txt', 'THIRD-PARTY-NOTICES.txt', 'LICENSE.electron.txt', 'LICENSES.chromium.html']

/** Where the 2 files Electron ships come from. electron-builder leaves them
 *  beside murmur.exe on Windows and deletes them on the Mac
 *  (app-builder-lib, electronMac.js), so the Mac takes the installed
 *  Electron's own copies, once they match the version being packed. npm ci
 *  alone does not download Electron; install-electron does. */
function electronNotices({ platform, root, appOutDir, electronVersion }) {
  if (platform === 'win32') return { move: true, license: join(appOutDir, 'LICENSE.electron.txt'), chromium: join(appOutDir, 'LICENSES.chromium.html') }
  const dist = join(root, 'node_modules', 'electron', 'dist')
  const versionFile = join(dist, 'version')
  const installed = existsSync(versionFile) ? readFileSync(versionFile, 'utf8').trim().replace(/^v/, '') : 'missing'
  if (installed !== electronVersion) throw new Error(`the installed Electron is ${installed} but the build packs ${electronVersion}; run npx install-electron`)
  return { move: false, license: join(dist, 'LICENSE'), chromium: join(dist, 'LICENSES.chromium.html') }
}

/** Fills <resources>/licenses. Throws rather than ship a build without its
 *  notices, or with notices for other versions than it holds. */
function writeAppNotices({ platform, root, appOutDir, resources, electronVersion }) {
  checkNotices(root)
  const from = electronNotices({ platform, root, appOutDir, electronVersion })
  const folder = join(resources, 'licenses')
  mkdirSync(folder, { recursive: true })
  copyFileSync(join(root, 'LICENSE'), join(folder, 'LICENSE.txt'))
  copyFileSync(join(root, 'THIRD-PARTY-NOTICES.md'), join(folder, 'THIRD-PARTY-NOTICES.txt'))
  const place = from.move ? renameSync : copyFileSync
  place(from.license, join(folder, 'LICENSE.electron.txt'))
  place(from.chromium, join(folder, 'LICENSES.chromium.html'))
  const empty = NOTICE_FILES.filter((name) => statSync(join(folder, name)).size === 0)
  if (empty.length > 0) throw new Error(`the app's licenses folder has an empty ${empty.join(', ')}`)
  // 3 big projects that ship inside Electron, so a cut or swapped file
  // cannot pass.
  const chromium = readFileSync(join(folder, 'LICENSES.chromium.html'), 'utf8')
  for (const project of ['ffmpeg', 'Node.js', 'V8 JavaScript Engine']) {
    if (!chromium.includes(`<span class="title">${project}</span>`)) throw new Error(`LICENSES.chromium.html does not list ${project}`)
  }
  return folder
}

module.exports = { NOTICE_FILES, checkNotices, thirdPartyNotices, writeAppNotices }
