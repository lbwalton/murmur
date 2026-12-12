// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest'
import { compareVersions, olderVersions, planPrune, versionOf } from './release-prune.js'

const file = (name, digest = `sha256:${name}`) => ({ name, digest })
const published = (...names) => ({ draft: false, assets: names.map((name) => ({ name, digest: `sha256:${name}` })) })

describe('versionOf', () => {
  it('reads the version from every kind of versioned release file', () => {
    expect(versionOf('murmur-0.1.19-universal.dmg')).toBe('0.1.19')
    expect(versionOf('murmur-0.1.19.exe.blockmap')).toBe('0.1.19')
    expect(versionOf('murmur-0.1.19.cdx.json')).toBe('0.1.19')
    expect(versionOf('murmur-0.1.19-test-6ef049a.exe')).toBe('0.1.19')
  })

  it('is null for files that belong to no version', () => {
    for (const name of ['latest.yml', 'latest-mac.yml', 'builder-debug.yml', 'SHA256SUMS', 'murmur-mac.dmg', 'murmur-windows.exe']) {
      expect(versionOf(name)).toBeNull()
    }
  })

  it('needs the name to start with the version', () => {
    expect(versionOf('notes-murmur-0.1.19.txt')).toBeNull()
    expect(versionOf('murmur-0.1.19')).toBeNull()
  })
})

describe('compareVersions', () => {
  it('compares numerically, so 0.1.10 is newer than 0.1.9', () => {
    expect(compareVersions('0.1.10', '0.1.9')).toBeGreaterThan(0)
    expect(compareVersions('0.1.9', '0.1.10')).toBeLessThan(0)
    expect(compareVersions('1.0.0', '0.9.99')).toBeGreaterThan(0)
    expect(compareVersions('0.1.24', '0.1.24')).toBe(0)
  })
})

describe('olderVersions', () => {
  it('lists only the versions older than the one kept, oldest first', () => {
    const names = ['murmur-0.1.10.exe', 'murmur-0.1.9.exe', 'murmur-0.1.24.exe', 'murmur-0.1.25.exe', 'latest.yml']
    expect(olderVersions(names, '0.1.24')).toEqual(['0.1.9', '0.1.10'])
  })
})

describe('planPrune', () => {
  it('deletes older files that are byte-identical to what their release published', () => {
    const files = [file('murmur-0.1.19-universal.dmg'), file('murmur-0.1.19-universal.dmg.blockmap')]
    const releases = { '0.1.19': published('murmur-0.1.19-universal.dmg', 'murmur-0.1.19-universal.dmg.blockmap') }
    const { remove, kept } = planPrune(files, '0.1.24', releases)
    expect(remove.map((r) => r.name)).toEqual(['murmur-0.1.19-universal.dmg', 'murmur-0.1.19-universal.dmg.blockmap'])
    expect(kept).toEqual([])
  })

  it('never touches the kept version, newer versions, or files with no version', () => {
    const files = [file('murmur-0.1.24.exe'), file('murmur-0.1.25.exe'), file('latest.yml'), file('SHA256SUMS'), file('murmur-mac.dmg')]
    const { remove, kept } = planPrune(files, '0.1.24', {})
    expect(remove).toEqual([])
    expect(kept).toEqual([])
  })

  it('treats 0.1.10 as newer than 0.1.9 when deciding what is old', () => {
    const files = [file('murmur-0.1.9.exe'), file('murmur-0.1.10.exe')]
    const releases = { '0.1.9': published('murmur-0.1.9.exe'), '0.1.10': published('murmur-0.1.10.exe') }
    expect(planPrune(files, '0.1.10', releases).remove.map((r) => r.name)).toEqual(['murmur-0.1.9.exe'])
  })

  it('keeps an older file, with the reason, whenever it cannot prove GitHub has the same bytes', () => {
    const files = [
      file('murmur-0.1.17.exe'),
      file('murmur-0.1.18.exe'),
      file('murmur-0.1.19-universal.dmg', 'sha256:rebuilt'),
      file('murmur-0.1.19-test-6ef049a.exe'),
      file('murmur-0.1.20.exe', null),
      file('murmur-0.1.21.exe')
    ]
    const releases = {
      '0.1.18': { ...published('murmur-0.1.18.exe'), draft: true },
      '0.1.19': published('murmur-0.1.19-universal.dmg'),
      '0.1.20': published('murmur-0.1.20.exe'),
      '0.1.21': { draft: false, assets: [{ name: 'murmur-0.1.21.exe', digest: null }] }
    }
    const { remove, kept } = planPrune(files, '0.1.24', releases)
    expect(remove).toEqual([])
    expect(kept).toEqual([
      { name: 'murmur-0.1.17.exe', reason: 'no v0.1.17 release on GitHub' },
      { name: 'murmur-0.1.18.exe', reason: 'v0.1.18 is still a draft' },
      { name: 'murmur-0.1.19-universal.dmg', reason: 'differs from the file v0.1.19 published' },
      { name: 'murmur-0.1.19-test-6ef049a.exe', reason: 'v0.1.19 did not publish this file' },
      { name: 'murmur-0.1.20.exe', reason: 'differs from the file v0.1.20 published' },
      { name: 'murmur-0.1.21.exe', reason: 'GitHub reports no digest for it' }
    ])
  })

  it('keeps an older file, saying why, when GitHub could not be asked about its release', () => {
    const files = [file('murmur-0.1.19.exe')]
    const releases = { '0.1.19': { error: 'could not ask GitHub about v0.1.19: HTTP 502' } }
    expect(planPrune(files, '0.1.24', releases)).toEqual({
      remove: [],
      kept: [{ name: 'murmur-0.1.19.exe', reason: 'could not ask GitHub about v0.1.19: HTTP 502' }]
    })
  })

  it('deletes nothing when the kept version cannot be compared with a file', () => {
    const files = [file('murmur-0.1.19.exe')]
    expect(planPrune(files, '0.1.19-rc.1', { '0.1.19': published('murmur-0.1.19.exe') })).toEqual({ remove: [], kept: [] })
  })
})
