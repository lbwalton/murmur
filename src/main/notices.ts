// SPDX-License-Identifier: GPL-3.0-only
// Open source notices, at the foot of the settings window (US-207): the
// licenses folder that scripts/after-pack.js puts in every packaged app.
// A development run has no such folder, and opens the notices on GitHub.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export const NOTICES_URL = 'https://github.com/lbwalton/murmur/blob/main/THIRD-PARTY-NOTICES.md'

export function noticesFolder(resources: string, packaged: boolean): string | null {
  const folder = join(resources, 'licenses')
  return packaged && existsSync(folder) ? folder : null
}

export interface NoticesOpener {
  /** Electron's shell.openPath: '' when it opened, else what went wrong. */
  openPath: (path: string) => Promise<string>
  openExternal: (url: string) => Promise<void>
}

/** Opens the folder, or the page on GitHub when it is missing or will not open. */
export async function openNotices(folder: string | null, shell: NoticesOpener): Promise<'folder' | 'page'> {
  if (folder !== null && (await shell.openPath(folder)) === '') return 'folder'
  await shell.openExternal(NOTICES_URL)
  return 'page'
}
