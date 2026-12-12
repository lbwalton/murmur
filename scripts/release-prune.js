#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-only
// Deletes the installers earlier releases left on this Mac (US-205).
//
//   npm run release:prune                    dry run against the latest release
//   npm run release:prune -- <version>       dry run, keeping <version> and newer
//   npm run release:prune -- [<version>] --apply
//
// Looks in release/ of every checkout of this repo (the main folder and
// each git worktree), top-level files only. A file goes only when it
// belongs to a version older than the kept one and GitHub's published
// release holds the same bytes (same name, same sha256). Anything else
// stays and is listed with the reason. release-* folders (hand-made
// copies of builds) are reported, never deleted. release:stable publish
// runs this with --apply once a release checks out.
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { existsSync, lstatSync, readFileSync, readdirSync, unlinkSync } = require('node:fs')
const { basename, join } = require('node:path')
const { olderVersions, planPrune, versionOf } = require('./lib/release-prune')

const REPO = 'lbwalton/murmur'
const root = join(__dirname, '..')

function gh(args) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

/** A release as { version, draft, assets }; null when GitHub says it has
 *  none; { error } when GitHub could not be asked (gh missing or logged
 *  out, a network or server error), so the reason printed is the real one. */
function release(tag) {
  try {
    const args = ['release', 'view', ...(tag ? [tag] : []), '--repo', REPO, '--json', 'tagName,isDraft,assets']
    const data = JSON.parse(gh(args))
    return {
      version: data.tagName.replace(/^v/, ''),
      draft: data.isDraft,
      assets: data.assets.map((a) => ({ name: a.name, digest: a.digest ?? null }))
    }
  } catch (error) {
    const said = String(error.stderr || error.message).trim().split('\n')[0]
    if (/release not found/i.test(said)) return null
    return { error: `could not ask GitHub about ${tag ?? 'the latest release'}: ${said}` }
  }
}

/** Every checkout of this repo: the main folder and each worktree. */
function checkouts() {
  const out = execFileSync('git', ['-C', root, 'worktree', 'list', '--porcelain'], { encoding: 'utf8' })
  return out.split('\n').filter((line) => line.startsWith('worktree ')).map((line) => line.slice('worktree '.length))
}

function sha256(file) {
  return `sha256:${createHash('sha256').update(readFileSync(file)).digest('hex')}`
}

function megabytes(bytes) {
  return `${Math.round(bytes / 1048576)}MB`
}

function sizeOf(dir) {
  try {
    return Number(execFileSync('du', ['-sk', dir], { encoding: 'utf8' }).split('\t')[0]) * 1024
  } catch {
    return 0
  }
}

/** Prunes 1 checkout's release/ folder and reports its release-*
 *  folders. Returns the bytes freed (or that would be freed). */
function pruneCheckout(checkout, keep, releases, apply) {
  let freed = 0
  const dir = join(checkout, 'release')
  // lstat, so a release/ that is a link to another folder is left alone
  if (existsSync(dir) && lstatSync(dir).isDirectory()) {
    const names = readdirSync(dir).filter((name) => lstatSync(join(dir, name)).isFile())
    for (const version of olderVersions(names, keep)) {
      if (!(version in releases)) releases[version] = release(`v${version}`)
    }
    const files = names.map((name) => {
      const version = versionOf(name)
      const published = version && releases[version]?.assets?.some((a) => a.name === name)
      return { name, digest: published ? sha256(join(dir, name)) : null }
    })
    const plan = planPrune(files, keep, Object.fromEntries(Object.entries(releases).filter(([, r]) => r)))
    for (const { name } of plan.remove) {
      const file = join(dir, name)
      const bytes = lstatSync(file).size
      if (apply) unlinkSync(file)
      freed += bytes
      console.log(`  ${apply ? 'deleted' : 'would delete'} ${megabytes(bytes).padStart(7)}  ${join(basename(checkout), 'release', name)}`)
    }
    for (const { name, reason } of plan.kept) {
      console.log(`  kept    ${''.padStart(7)}  ${join(basename(checkout), 'release', name)}: ${reason}`)
    }
  }
  for (const entry of readdirSync(checkout)) {
    const full = join(checkout, entry)
    if (entry.startsWith('release-') && lstatSync(full).isDirectory()) {
      console.log(`  left    ${megabytes(sizeOf(full)).padStart(7)}  ${join(basename(checkout), entry)}/: a hand-made copy of builds; delete it yourself once it is not needed`)
    }
  }
  return freed
}

function main() {
  const args = process.argv.slice(2)
  const apply = args.includes('--apply')
  const wanted = args.find((a) => !a.startsWith('--'))?.replace(/^v/, '')
  const label = wanted ? `v${wanted}` : 'the latest release'
  const keep = release(wanted ? `v${wanted}` : undefined)
  if (keep?.error) {
    console.error(`release prune: ${keep.error}; nothing is deleted`)
    return false
  }
  if (!keep || keep.draft) {
    console.error(`release prune: ${label} is not published on GitHub yet; nothing is deleted before it is`)
    return false
  }
  if (!/^\d+\.\d+\.\d+$/.test(keep.version)) {
    console.error(`release prune: v${keep.version} is not an x.y.z version; nothing is deleted`)
    return false
  }
  console.log(`release prune: keeping v${keep.version} and newer${apply ? '' : ' (dry run; add --apply to delete)'}`)

  const releases = {}
  let freed = 0
  let failed = false
  for (const checkout of checkouts()) {
    if (!existsSync(checkout)) continue // a worktree whose folder is gone
    try {
      freed += pruneCheckout(checkout, keep.version, releases, apply)
    } catch (error) {
      // 1 unreadable folder or file stops only its own checkout
      failed = true
      console.error(`  error   ${basename(checkout)}: ${error.message}`)
    }
  }
  console.log(`release prune: ${apply ? 'freed' : 'would free'} ${megabytes(freed)}${failed ? ' (some checkouts had errors, listed above)' : ''}`)
  return !failed
}

try {
  process.exit(main() ? 0 : 1)
} catch (error) {
  console.error(`release prune: ${error.message}`)
  process.exit(1)
}
