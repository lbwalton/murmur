// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest'
import { chordRefusal, isSafeBinding, parseBinding } from './binding'
import { KNOWN_CHORD_PHRASES, chordClash, chordWarning, saferChords } from './known-chords'

// Every letter, some F-keys, a digit and space, as uiohook names them.
const keys: Record<string, number> = { space: 57, f7: 65, f8: 66, f9: 67, f12: 88, '1': 2 }
for (let i = 0; i < 26; i += 1) keys[String.fromCharCode(97 + i)] = 100 + i
const letters = 'abcdefghijklmnopqrstuvwxyz'.split('')
const parse = (binding: string): NonNullable<ReturnType<typeof parseBinding>> => {
  const parsed = parseBinding(binding, keys)
  if (!parsed) throw new Error(`did not parse: ${binding}`)
  return parsed
}
const clash = (binding: string, platform: string): ReturnType<typeof chordClash> => chordClash(parse(binding), platform)
/** The letters a modifier set is warned about on a platform. */
const warned = (prefix: string, platform: string): string =>
  letters.filter((l) => clash(`${prefix}${l.toUpperCase()}`, platform) !== null).join('')

describe('chordClash (US-189): what a chord already does in the app in front', () => {
  it('pins every Ctrl key in AppKit StandardKeyBinding.dict on macOS, and only those', () => {
    expect(warned('Ctrl+', 'darwin')).toBe('abdefhklnoptvy')
    expect(clash('Ctrl+F', 'darwin')).toEqual({ does: 'also moves the cursor forward a character in a text box', types: false })
    expect(clash('Ctrl+T', 'darwin')?.does).toBe('also swaps the characters beside the cursor in a text box')
    expect(warned('Ctrl+Shift+', 'darwin')).toBe('abefnpv')
    expect(clash('Ctrl+Shift+F', 'darwin')?.does).toBe('also extends the selection in a text box')
    expect(warned('Ctrl+Alt+', 'darwin')).toBe('bf')
    expect(warned('Ctrl+Alt+Shift+', 'darwin')).toBe('bf')
    expect(clash('Ctrl+Alt+B', 'darwin')?.does).toBe('also moves the cursor back a word in a text box')
  })

  it('names every Cmd letter on macOS, and Cmd+Shift only where Apple or Chrome lists it', () => {
    expect(warned('Cmd+', 'darwin')).toBe(letters.join(''))
    expect(clash('Cmd+Z', 'darwin')?.does).toBe('is also Undo in most apps')
    expect(clash('Cmd+Q', 'darwin')?.does).toBe('also quits the app in front')
    expect(warned('Cmd+Shift+', 'darwin')).toBe('abcdfghijklmnopqrstuwz')
    expect(clash('Cmd+Shift+Z', 'darwin')?.does).toBe('is also Redo in most apps')
    expect(clash('Cmd+Shift+T', 'darwin')?.does).toBe('also makes the line a title in Notes and reopens a closed tab in Chrome')
    expect(clash('Cmd+Shift+E', 'darwin')).toBeNull()
    expect(warned('Cmd+Alt+', 'darwin')).toBe('')
    expect(warned('Ctrl+Cmd+', 'darwin')).toBe('')
  })

  it('names every Ctrl letter on Windows, and Ctrl+Shift only where Microsoft or Chrome lists it', () => {
    expect(warned('Ctrl+', 'win32')).toBe(letters.join(''))
    expect(clash('Ctrl+F', 'win32')?.does).toBe('is also Find in most apps')
    expect(warned('Ctrl+Shift+', 'win32')).toBe('abdefghjklmnoqrstuvw')
    expect(clash('Ctrl+Shift+T', 'win32')?.does).toBe('also reopens a closed tab in Chrome')
    expect(clash('Ctrl+Shift+Z', 'win32')).toBeNull()
    // The Windows key is Cmd here: Windows owns those combos, not a text box.
    for (const binding of ['Cmd+F', 'Ctrl+Cmd+F', 'Cmd+Shift+F', 'Alt+F']) expect(clash(binding, 'win32'), binding).toBeNull()
  })

  it('says when the key types over the selection', () => {
    for (const platform of ['darwin', 'win32']) {
      expect(clash('Shift+W', platform)).toEqual({ does: 'types a capital letter in a text box', types: true })
    }
    expect(clash('Alt+W', 'darwin')).toEqual({ does: 'types a special character in a text box', types: true })
    expect(clash('Alt+Shift+W', 'darwin')?.types).toBe(true)
    // Windows reads Ctrl+Alt as AltGr, Shift or not.
    expect(warned('Ctrl+Alt+', 'win32')).toBe(letters.join(''))
    expect(clash('Ctrl+Alt+Shift+W', 'win32')?.does).toBe(
      'types a character on keyboards with an AltGr key, like German or US-International'
    )
  })

  it('never judges F-keys, digits, space, modifier-only combos or another platform', () => {
    for (const platform of ['darwin', 'win32']) {
      for (const binding of ['F12', 'Ctrl+Shift+F9', 'Ctrl+Alt+Shift+F8', 'Ctrl+F12', 'Ctrl+Space', 'Ctrl+1', 'Cmd+F12']) {
        expect(clash(binding, platform), `${binding} on ${platform}`).toBeNull()
      }
      expect(chordClash(parse('Ctrl+Alt'), platform)).toBeNull()
    }
    expect(clash('Ctrl+F', 'linux')).toBeNull()
    expect(clash('Shift+W', 'linux')).toBeNull()
  })

  it('is only a warning: a chord it names still arms', () => {
    const chord = parse('Ctrl+F')
    expect(isSafeBinding(chord)).toBe(true)
    expect(chordRefusal(chord, parse('Ctrl+Space'), [])).toBeNull()
  })
})

describe('saferChords: what murmur suggests instead', () => {
  it('is Ctrl+Option+Shift and a letter on the Mac, an F-key on Windows, and nothing elsewhere', () => {
    expect(saferChords('fix', 'darwin')).toEqual(['Ctrl+Alt+Shift+W'])
    expect(saferChords('transform', 'darwin')).toEqual(['Ctrl+Alt+Shift+T'])
    expect(saferChords('fix', 'win32')).toEqual(['Ctrl+Alt+Shift+F8'])
    expect(saferChords('transform', 'win32')).toEqual(['Ctrl+Alt+Shift+F7'])
    expect(saferChords('fix', 'linux')).toEqual([])
  })

  it('suggests only chords that parse, arm, and warn about nothing themselves', () => {
    for (const platform of ['darwin', 'win32']) {
      for (const kind of ['fix', 'transform'] as const) {
        for (const chord of saferChords(kind, platform)) {
          const parsed = parse(chord)
          expect(isSafeBinding(parsed), chord).toBe(true)
          expect(chordRefusal(parsed, parse('Ctrl+Space'), []), chord).toBeNull()
          expect(chordClash(parsed, platform), `${chord} on ${platform}`).toBeNull()
        }
      }
    }
  })

  it('rides along with a warning, for the chord kind', () => {
    expect(chordWarning(parse('Ctrl+T'), 'transform', 'darwin')).toEqual({
      does: 'also swaps the characters beside the cursor in a text box',
      types: false,
      safer: ['Ctrl+Alt+Shift+T']
    })
    expect(chordWarning(parse('Ctrl+Alt+Shift+W'), 'fix', 'darwin')).toBeNull()
  })

  it('leaves out a suggestion the person\'s other shortcuts would turn down', () => {
    // A modifier-only dictation hotkey (Ctrl+Alt) is contained in the suggestion.
    const dictation = parse('Ctrl+Alt')
    const refused = (chord: string): boolean => chordRefusal(parse(chord), dictation, []) !== null
    expect(chordWarning(parse('Ctrl+F'), 'fix', 'darwin', refused)?.safer).toEqual([])
    expect(chordWarning(parse('Ctrl+F'), 'fix', 'darwin', () => false)?.safer).toEqual(['Ctrl+Alt+Shift+W'])
  })
})

describe('the copy', () => {
  it('follows the copy rules and reads after a chord name', () => {
    expect(KNOWN_CHORD_PHRASES.length).toBeGreaterThan(100)
    for (const phrase of KNOWN_CHORD_PHRASES) {
      expect(phrase).toMatch(/^(also |is also |types )/)
      expect(phrase).not.toMatch(/[—–]| - |--/)
      expect(phrase).not.toMatch(/\b(one|two|three|versus)\b/i)
      expect(phrase).not.toMatch(/murmur|\.$/i)
    }
  })
})
