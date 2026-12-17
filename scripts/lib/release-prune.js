// SPDX-License-Identifier: GPL-3.0-only
// Which local release files are safe to delete once a newer release is
// on GitHub (US-205). Each build leaves about 860MB of installers in
// release/, and electron-builder never removes the old ones. Pure: the
// CLI in scripts/release-prune.js does the IO.

/** The version a release file belongs to, or null for files that carry
 *  none (latest.yml, builder-debug.yml, SHA256SUMS, the stable copies). */
function versionOf(name) {
  const match = /^murmur-(\d+)\.(\d+)\.(\d+)[-.]/.exec(name)
  return match ? match.slice(1, 4).join('.') : null
}

/** Numeric compare of x.y.z versions, so 0.1.10 sorts after 0.1.9. */
function compareVersions(a, b) {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i]
  }
  return 0
}

/** The versions older than keep that have files here: the only ones
 *  worth asking GitHub about. */
function olderVersions(names, keep) {
  const versions = new Set()
  for (const name of names) {
    const version = versionOf(name)
    if (version && compareVersions(version, keep) < 0) versions.add(version)
  }
  return [...versions].sort(compareVersions)
}

/**
 * Splits local files into the ones to delete and the ones to keep.
 * files: [{ name, digest }] where digest is `sha256:<hex>` (null when not
 * read). releases: { [version]: { draft, assets: [{ name, digest }] } },
 * with no entry when GitHub has no release for that version, or
 * { error } when GitHub could not be asked. A file is deleted only when
 * it belongs to a version older than keep and is a byte-for-byte copy of
 * the same-named asset of that version's published release. Everything
 * else stays, with the reason.
 */
function planPrune(files, keep, releases) {
  const remove = []
  const kept = []
  for (const file of files) {
    const version = versionOf(file.name)
    if (!version || !(compareVersions(version, keep) < 0)) continue
    const release = releases[version]
    let reason = null
    if (!release) reason = `no v${version} release on GitHub`
    else if (release.error) reason = release.error
    else if (release.draft) reason = `v${version} is still a draft`
    else {
      const asset = release.assets.find((a) => a.name === file.name)
      if (!asset) reason = `v${version} did not publish this file`
      else if (!asset.digest) reason = `GitHub reports no digest for it`
      else if (asset.digest !== file.digest) reason = `differs from the file v${version} published`
    }
    if (reason) kept.push({ name: file.name, reason })
    else remove.push({ name: file.name, version })
  }
  return { remove, kept }
}

module.exports = { versionOf, compareVersions, olderVersions, planPrune }
