// SPDX-License-Identifier: GPL-3.0-only
// The notices every build carries (US-207). electron-builder deletes
// Electron's 2 files from a Mac app, which shipped without them up to
// 0.1.24.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { NOTICE_FILES, thirdPartyNotices, writeAppNotices } from './notices'

const CHROMIUM = ['ffmpeg', 'Node.js', 'V8 JavaScript Engine'].map((name) => `<span class="title">${name}</span>`).join('\n')
const dirs = []
const write = (root, path, text) => {
  mkdirSync(join(root, path, '..'), { recursive: true })
  writeFileSync(join(root, path), text)
}
const remove = (root, path) => rmSync(join(root, path))
/** A tiny project with its packages installed and its notices written. */
function project() {
  const root = mkdtempSync(join(tmpdir(), 'murmur-notices-'))
  dirs.push(root)
  const pkg = (name, meta) => {
    write(root, `node_modules/${name}/package.json`, JSON.stringify({ name, version: '1.0.0', license: 'MIT', ...meta }))
    write(root, `node_modules/${name}/LICENSE`, `The ${name} license`)
  }
  write(root, 'package.json', JSON.stringify({ name: 'app', dependencies: { hook: '1' } }))
  write(root, 'LICENSE', 'GNU GENERAL PUBLIC LICENSE')
  pkg('hook', { dependencies: { loader: '1' } })
  for (const name of ['loader', 'react', 'react-dom', 'shared']) pkg(name)
  pkg('electron', { version: '44.0.0', dependencies: { downloader: '1' } })
  write(root, 'node_modules/electron/dist/version', '44.0.0')
  write(root, 'node_modules/electron/dist/LICENSE', 'The Electron license')
  write(root, 'node_modules/electron/dist/LICENSES.chromium.html', CHROMIUM)
  write(root, 'THIRD-PARTY-NOTICES.md', thirdPartyNotices(root).text)
  return root
}
const pack = (root, platform, more = {}) =>
  writeAppNotices({ platform, root, appOutDir: join(root, 'out'), resources: join(root, 'out', 'resources'), electronVersion: '44.0.0', ...more })
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('THIRD-PARTY-NOTICES.md', () => {
  it('lists what ships, all the way down, and no download tooling', () => {
    const { text } = thirdPartyNotices(project())
    for (const name of ['hook', 'loader', 'react', 'react-dom']) expect(text).toContain(`## ${name} 1.0.0`)
    expect(text).toContain('## electron 44.0.0')
    expect(text).not.toContain('downloader')
  })

  it('names the version that ships when a package has its own copy of another', () => {
    const root = project()
    write(root, 'node_modules/hook/package.json', JSON.stringify({ name: 'hook', version: '1.0.0', license: 'MIT', dependencies: { shared: '2' } }))
    write(root, 'node_modules/hook/node_modules/shared/package.json', JSON.stringify({ name: 'shared', version: '2.0.0', license: 'MIT' }))
    write(root, 'node_modules/hook/node_modules/shared/LICENSE', 'The newer shared license')
    const { text } = thirdPartyNotices(root)
    expect(text).toContain('## shared 2.0.0')
    expect(text).toContain('The newer shared license')
    expect(text).not.toContain('## shared 1.0.0')
  })

  it('refuses a package with no license text, and reads one in any case with any line endings', () => {
    const root = project()
    remove(root, 'node_modules/loader/LICENSE')
    expect(() => thirdPartyNotices(root)).toThrow('loader 1.0.0')
    write(root, 'node_modules/loader/license.md', 'line 1\r\nline 2')
    expect(thirdPartyNotices(root).text).toContain('line 1\nline 2')
  })

  it('gives the license of code that ships inside a package or inside Electron', () => {
    const { text } = thirdPartyNotices(project())
    expect(text).toMatch(/## libuiohook[\s\S]*GNU LESSER GENERAL PUBLIC LICENSE/)
    expect(text).toMatch(/## Mantle[\s\S]*Bitswift/)
    expect(text).toMatch(/## ReactiveObjC[\s\S]*GitHub, Inc\./)
    expect(text).toMatch(/## elevate[\s\S]*Kai Liu/)
    expect(text).toMatch(/## Bricolage Grotesque[\s\S]*SIL OPEN FONT LICENSE/)
  })
})

describe("the app's licenses folder", () => {
  /** Each file holds its own text, not only the right name. */
  const holdsAll = (root, folder) => {
    const read = (name) => readFileSync(join(folder, name), 'utf8')
    expect(readdirSync(folder).sort()).toEqual([...NOTICE_FILES].sort())
    expect(read('LICENSE.txt')).toBe('GNU GENERAL PUBLIC LICENSE')
    expect(read('THIRD-PARTY-NOTICES.txt')).toBe(thirdPartyNotices(root).text)
    expect(read('LICENSE.electron.txt')).toBe('The Electron license')
    expect(read('LICENSES.chromium.html')).toBe(CHROMIUM)
  }

  it('holds all 4 files in a Mac app, from the installed Electron', () => {
    const root = project()
    holdsAll(root, pack(root, 'darwin'))
    expect(existsSync(join(root, 'node_modules/electron/dist/LICENSES.chromium.html'))).toBe(true)
  })

  it('holds the same 4 on Windows, moved from beside murmur.exe', () => {
    const root = project()
    write(root, 'out/LICENSE.electron.txt', 'The Electron license')
    write(root, 'out/LICENSES.chromium.html', CHROMIUM)
    holdsAll(root, pack(root, 'win32'))
    for (const file of ['LICENSE.electron.txt', 'LICENSES.chromium.html']) expect(existsSync(join(root, 'out', file))).toBe(false)
  })

  it('stops a build whose notices are behind what is installed', () => {
    const root = project()
    write(root, 'node_modules/react/package.json', JSON.stringify({ name: 'react', version: '2.0.0', license: 'MIT' }))
    expect(() => pack(root, 'darwin')).toThrow('npm run notices')
  })

  it('stops a build whose Electron is not the one installed, or whose files are missing, empty or cut', () => {
    expect(() => pack(project(), 'darwin', { electronVersion: '45.0.0' })).toThrow('npx install-electron')
    expect(() => pack(project(), 'win32')).toThrow('ENOENT')
    const empty = project()
    write(empty, 'node_modules/electron/dist/LICENSE', '')
    expect(() => pack(empty, 'darwin')).toThrow('LICENSE.electron.txt')
    const cut = project()
    write(cut, 'node_modules/electron/dist/LICENSES.chromium.html', CHROMIUM.split('\n')[0])
    expect(() => pack(cut, 'darwin')).toThrow('does not list Node.js')
  })
})
