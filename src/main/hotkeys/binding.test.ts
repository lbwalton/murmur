// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest'
import {
  buildKeyMap,
  chordRefusal,
  isPlainPress,
  isSafeBinding,
  matchesEvent,
  parseBinding,
  sameBinding,
  textKeyUse
} from './binding'

const keyMap = { space: 57, a: 30, f19: 102 }

describe('parseBinding', () => {
  it('parses a bare key', () => {
    expect(parseBinding('Space', keyMap)).toEqual({
      code: 57,
      keyName: 'space',
      ctrl: false,
      alt: false,
      shift: false,
      meta: false
    })
  })

  it('parses modifier-only combos', () => {
    expect(parseBinding('Ctrl+Alt', keyMap)).toMatchObject({
      code: null,
      ctrl: true,
      alt: true,
      shift: false,
      meta: false
    })
    expect(parseBinding('Cmd', keyMap)).toMatchObject({ code: null, meta: true })
  })

  it('parses modifiers with aliases, any casing, stray spaces', () => {
    expect(parseBinding('Ctrl+Space', keyMap)?.ctrl).toBe(true)
    expect(parseBinding('Control + space', keyMap)?.ctrl).toBe(true)
    expect(parseBinding('Option+A', keyMap)).toMatchObject({ alt: true, code: 30 })
    expect(parseBinding('Cmd+Shift+F19', keyMap)).toMatchObject({
      meta: true,
      shift: true,
      code: 102
    })
  })

  it('rejects unknown keys, unknown modifiers, empty strings', () => {
    expect(parseBinding('Hyper+Space', keyMap)).toBeNull()
    expect(parseBinding('Ctrl+Banana', keyMap)).toBeNull()
    expect(parseBinding('', keyMap)).toBeNull()
    expect(parseBinding('+', keyMap)).toBeNull()
  })
})

describe('matchesEvent', () => {
  const binding = parseBinding('Ctrl+Space', keyMap)
  if (!binding) throw new Error('setup failed')

  const event = (over: Partial<Parameters<typeof matchesEvent>[1]> = {}) => ({
    keycode: 57,
    ctrlKey: true,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ...over
  })

  it('matches the exact combo', () => {
    expect(matchesEvent(binding, event())).toBe(true)
  })

  it('rejects wrong key or extra or missing modifiers', () => {
    expect(matchesEvent(binding, event({ keycode: 30 }))).toBe(false)
    expect(matchesEvent(binding, event({ ctrlKey: false }))).toBe(false)
    expect(matchesEvent(binding, event({ shiftKey: true }))).toBe(false)
  })
})

describe('isSafeBinding', () => {
  it('accepts modifier combos and modified keys', () => {
    expect(isSafeBinding(parseBinding('Ctrl+Alt', keyMap)!)).toBe(true)
    expect(isSafeBinding(parseBinding('Alt+Space', keyMap)!)).toBe(true)
    expect(isSafeBinding(parseBinding('Cmd+A', keyMap)!)).toBe(true)
  })

  it('accepts bare function keys', () => {
    expect(isSafeBinding(parseBinding('F19', keyMap)!)).toBe(true)
  })

  it('rejects bare typing keys that would fire mid-sentence', () => {
    expect(isSafeBinding(parseBinding('A', keyMap)!)).toBe(false)
    expect(isSafeBinding(parseBinding('Space', keyMap)!)).toBe(false)
  })
})

describe('buildKeyMap', () => {
  it('lowercases names and keeps only numeric values', () => {
    expect(buildKeyMap({ Space: 57, A: 30, toString: () => '' })).toEqual({ space: 57, a: 30 })
  })
})

describe('chordRefusal', () => {
  const km = { v: 47, f12: 88 }
  const parse = (s: string) => parseBinding(s, km)!

  it('refuses a chord without a regular key', () => {
    expect(chordRefusal(parse('Ctrl+Shift'), null)).toBe('needs-key')
  })

  it('refuses a chord whose modifiers contain a modifier-only dictation binding', () => {
    expect(chordRefusal(parse('Ctrl+Alt+V'), parse('Ctrl+Alt'))).toBe('collides')
    expect(chordRefusal(parse('Ctrl+Alt+Shift+V'), parse('Ctrl+Alt'))).toBe('collides')
  })

  it('allows a chord that avoids the dictation modifiers', () => {
    expect(chordRefusal(parse('Ctrl+F12'), parse('Ctrl+Alt'))).toBeNull()
    expect(chordRefusal(parse('Shift+V'), parse('Ctrl+Alt'))).toBeNull()
  })

  it('never collides with a different keyed dictation binding or a missing one', () => {
    const spaceMap = { space: 57, v: 47 }
    expect(
      chordRefusal(parseBinding('Alt+V', spaceMap)!, parseBinding('Alt+Space', spaceMap))
    ).toBeNull()
    expect(chordRefusal(parse('Ctrl+V'), null)).toBeNull()
  })

  it('refuses the dictation binding itself and any chord already taken', () => {
    expect(chordRefusal(parse('Ctrl+F12'), parse('Ctrl+F12'))).toBe('collides')
    expect(chordRefusal(parse('Ctrl+F12'), parse('Ctrl+Alt'), [parse('Ctrl+F12')])).toBe('collides')
    expect(chordRefusal(parse('Ctrl+F12'), parse('Ctrl+Alt'), [parse('Shift+F12')])).toBeNull()
    expect(chordRefusal(parse('ctrl+f12'), null, [parse('Ctrl+F12')])).toBe('collides')
  })
})

describe('sameBinding', () => {
  it('compares key and every modifier', () => {
    const km = { f12: 88 }
    const parse = (s: string) => parseBinding(s, km)!
    expect(sameBinding(parse('Ctrl+F12'), parse('Ctrl+F12'))).toBe(true)
    expect(sameBinding(parse('Ctrl+F12'), parse('Ctrl+Shift+F12'))).toBe(false)
    expect(sameBinding(parse('Ctrl+Alt'), parse('Ctrl+Alt'))).toBe(true)
    expect(sameBinding(parse('Ctrl+Alt'), parse('Ctrl'))).toBe(false)
  })
})

describe('isPlainPress', () => {
  const ev = (mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) => ({
    keycode: 1,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ...mods
  })

  it('is true only with no modifier held', () => {
    expect(isPlainPress(ev())).toBe(true)
    expect(isPlainPress(ev({ ctrlKey: true }))).toBe(false)
    expect(isPlainPress(ev({ altKey: true }))).toBe(false)
    expect(isPlainPress(ev({ shiftKey: true }))).toBe(false)
    expect(isPlainPress(ev({ metaKey: true }))).toBe(false)
    // Force Quit on the Mac.
    expect(isPlainPress(ev({ metaKey: true, altKey: true }))).toBe(false)
  })
})

describe('textKeyUse (US-189): chords a text box already answers', () => {
  // Every letter, the F-keys, and space, as uiohook names them.
  const keys: Record<string, number> = { space: 57, f9: 67, f12: 88, '1': 2 }
  for (let i = 0; i < 26; i += 1) keys[String.fromCharCode(97 + i)] = 100 + i
  const use = (binding: string, platform: string): ReturnType<typeof textKeyUse> => {
    const parsed = parseBinding(binding, keys)
    if (!parsed) throw new Error(`did not parse: ${binding}`)
    return textKeyUse(parsed, platform)
  }
  const letters = 'abcdefghijklmnopqrstuvwxyz'.split('')

  it('pins every Ctrl key in AppKit StandardKeyBinding.dict on macOS, and only those', () => {
    const mac: Record<string, string> = {
      a: 'moves', b: 'moves', d: 'deletes', e: 'moves', f: 'moves', h: 'deletes', k: 'deletes',
      l: 'scrolls', n: 'moves', o: 'edits', p: 'moves', t: 'edits', v: 'moves', y: 'edits'
    }
    for (const letter of letters) {
      expect(use(`Ctrl+${letter.toUpperCase()}`, 'darwin'), `Ctrl+${letter}`).toBe(mac[letter] ?? null)
    }
  })

  it('pins every Ctrl+Shift key on macOS: they change the selection', () => {
    const shifted = new Set(['a', 'b', 'e', 'f', 'n', 'p', 'v'])
    for (const letter of letters) {
      expect(use(`Ctrl+Shift+${letter.toUpperCase()}`, 'darwin'), `Ctrl+Shift+${letter}`).toBe(shifted.has(letter) ? 'selects' : null)
    }
  })

  it('pins Ctrl+Option B and F on macOS, with and without Shift, and no other Ctrl+Option letter', () => {
    for (const letter of letters) {
      const word = letter === 'b' || letter === 'f'
      expect(use(`Ctrl+Alt+${letter.toUpperCase()}`, 'darwin'), `Ctrl+Option+${letter}`).toBe(word ? 'moves' : null)
      expect(use(`Ctrl+Option+Shift+${letter.toUpperCase()}`, 'darwin'), `Ctrl+Option+Shift+${letter}`).toBe(word ? 'selects' : null)
    }
  })

  it('flags any Cmd+letter on macOS as an app menu key, and Cmd with another modifier is not this check', () => {
    for (const letter of letters) expect(use(`Cmd+${letter.toUpperCase()}`, 'darwin'), `Cmd+${letter}`).toBe('menu')
    expect(use('Cmd+Shift+F', 'darwin')).toBeNull()
    expect(use('Cmd+F12', 'darwin')).toBeNull()
  })

  it('flags any Ctrl+letter on Windows, and none of the Mac-only combos', () => {
    for (const letter of letters) expect(use(`Ctrl+${letter.toUpperCase()}`, 'win32'), `Ctrl+${letter}`).toBe('app')
    expect(use('Ctrl+Shift+F', 'win32')).toBeNull()
    expect(use('Ctrl+Alt+F', 'win32')).toBeNull()
    expect(use('Cmd+F', 'win32')).toBeNull()
  })

  it('lets the safe chords through on both: Ctrl+Shift+F9 everywhere, F12 on macOS', () => {
    for (const platform of ['darwin', 'win32']) {
      expect(use('Ctrl+Shift+F9', platform)).toBeNull()
      expect(use('Ctrl+F12', platform)).toBeNull()
      expect(use('Ctrl+Space', platform)).toBeNull()
      expect(use('Ctrl+1', platform)).toBeNull()
    }
    expect(use('F12', 'darwin')).toBeNull()
    // Plain letters and Shift or Option letters are not this check's to judge.
    expect(use('Shift+F', 'darwin')).toBeNull()
    expect(use('Alt+F', 'darwin')).toBeNull()
  })

  it('never judges a modifier-only combo or another platform', () => {
    expect(textKeyUse(parseBinding('Ctrl+Alt', keys)!, 'darwin')).toBeNull()
    expect(use('Ctrl+F', 'linux')).toBeNull()
  })

  it('is its own check: a text key is still a chord murmur arms', () => {
    const chord = parseBinding('Ctrl+F', keys)!
    expect(isSafeBinding(chord)).toBe(true)
    expect(chordRefusal(chord, parseBinding('Ctrl+Space', keys), [])).toBeNull()
  })
})
