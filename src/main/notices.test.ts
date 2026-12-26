// SPDX-License-Identifier: GPL-3.0-only
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { NOTICES_URL, noticesFolder, openNotices } from './notices'

const resources = mkdtempSync(join(tmpdir(), 'murmur-notices-'))
afterAll(() => rmSync(resources, { recursive: true, force: true }))
const shell = (answer: string) => ({ openPath: vi.fn(async () => answer), openExternal: vi.fn(async () => undefined) })

describe('open source notices (US-207)', () => {
  it('finds the folder only in a packaged app that has one', () => {
    expect(noticesFolder(resources, true)).toBeNull()
    mkdirSync(join(resources, 'licenses'))
    expect(noticesFolder(resources, true)).toBe(join(resources, 'licenses'))
    expect(noticesFolder(resources, false)).toBeNull()
  })

  it('opens the folder, and nothing on the web', async () => {
    const s = shell('')
    expect(await openNotices('/app/licenses', s)).toBe('folder')
    expect(s.openPath).toHaveBeenCalledWith('/app/licenses')
    expect(s.openExternal).not.toHaveBeenCalled()
  })

  it('opens the page on GitHub when there is no folder, or it will not open', async () => {
    for (const [folder, s] of [[null, shell('')], ['/app/licenses', shell('no app for that')]] as const) {
      expect(await openNotices(folder, s)).toBe('page')
      expect(s.openExternal).toHaveBeenCalledWith(NOTICES_URL)
    }
  })
})
