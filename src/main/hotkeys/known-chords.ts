// SPDX-License-Identifier: GPL-3.0-only
// What a Fix a word or Transform chord already does in the app in front
// (US-189). The hook only listens, so the app gets the key too: a chord
// a text box answers can move the cursor, drop the selection or type
// over it before murmur's copy reads it (Ctrl+F on a Mac, 2026-11-25).
// This is a warning, never a refusal: the chord stays armed and the
// person may keep it. A chord is warned about only when it is listed
// here, and the warning says what it does.
//
// Sources, checked 2026-12-02 (only what these pages list, by name):
// - macOS text system: AppKit's StandardKeyBinding.dict, read with plutil.
// - Apple, Mac keyboard shortcuts: support.apple.com/en-us/102650
// - Apple, Notes on Mac shortcuts: support.apple.com/guide/notes/apd46c25187e/mac
// - Google, Chrome shortcuts (Windows and Mac): support.google.com/chrome/answer/157179
// - Microsoft, Windows shortcuts: support.microsoft.com, "Keyboard shortcuts in Windows"
// - Microsoft, Word and Excel shortcuts for Windows: support.microsoft.com
// - Microsoft, keyboard UI guidelines: "Avoid CTRL+ALT combinations because
//   the system interprets this combination in some language versions as an
//   ALTGR key" (learn.microsoft.com, guidelines-for-keyboard-user-interface-design)

import type { ParsedBinding } from './binding'

export interface ChordClash {
  /** What else the key does, read after the chord's name: "Cmd+Z is also Undo in most apps". */
  does: string
  /** The key types a character, which lands on the selected text. */
  types: boolean
}

export interface ChordWarning extends ChordClash {
  /** Chords murmur suggests instead, for this kind on this computer. */
  safer: string[]
}

export type ChordKind = 'fix' | 'transform'

/** The Ctrl keys in StandardKeyBinding.dict: moveToBeginningOfParagraph (A),
 *  moveBackward (B), deleteForward (D), moveToEndOfParagraph (E),
 *  moveForward (F), deleteBackward (H), deleteToEndOfParagraph (K),
 *  centerSelectionInVisibleArea (L), moveDown (N),
 *  insertNewlineIgnoringFieldEditor (O), moveUp (P), transpose (T),
 *  pageDown (V), yank (Y). */
const MAC_CTRL: Record<string, string> = {
  a: 'also moves the cursor to the start of the line in a text box',
  b: 'also moves the cursor back a character in a text box',
  d: 'also deletes the character after the cursor in a text box',
  e: 'also moves the cursor to the end of the line in a text box',
  f: 'also moves the cursor forward a character in a text box',
  h: 'also deletes the character before the cursor in a text box',
  k: 'also deletes to the end of the line in a text box',
  l: 'also scrolls a text box to center the cursor',
  n: 'also moves the cursor down a line in a text box',
  o: 'also adds a new line after the cursor in a text box',
  p: 'also moves the cursor up a line in a text box',
  t: 'also swaps the characters beside the cursor in a text box',
  v: 'also moves the cursor down a page in a text box',
  y: 'also pastes back what Ctrl+K deleted in a text box'
}
/** Ctrl+Shift in the same file: the same moves, growing the selection. */
const MAC_CTRL_SHIFT = new Set(['a', 'b', 'e', 'f', 'n', 'p', 'v'])
/** Ctrl+Option in the same file: a word back (B) or forward (F). */
const MAC_CTRL_OPTION: Record<string, string> = {
  b: 'also moves the cursor back a word in a text box',
  f: 'also moves the cursor forward a word in a text box'
}

const MAC_CMD: Record<string, string> = {
  a: 'is also Select All in most apps',
  b: 'is also Bold in most apps',
  c: 'is also Copy in most apps',
  d: 'also duplicates the note in Notes and bookmarks the page in Chrome',
  e: 'also ejects a disk in Finder and searches for the selected text in Chrome',
  f: 'is also Find in most apps',
  g: 'is also Find Again in most apps',
  h: 'also hides the app in front',
  i: 'is also Italic in most apps',
  j: 'also shows view options in Finder',
  k: 'also adds a link in most apps',
  l: 'also adds a divider line in Notes and jumps to the address bar in Chrome',
  m: 'also minimizes the window in front',
  n: 'also opens a new window or note in most apps',
  o: 'is also Open in most apps',
  p: 'is also Print in most apps',
  q: 'also quits the app in front',
  r: 'also reloads the page in Safari and some other apps',
  s: 'is also Save in most apps',
  t: 'also opens a new tab in most apps',
  u: 'is also Underline in most apps',
  v: 'is also Paste in most apps',
  w: 'also closes the window in front',
  x: 'is also Cut in most apps',
  y: 'also opens Quick Look in Finder and History in Chrome',
  z: 'is also Undo in most apps'
}

/** E, V, X and Y are on none of the pages above. */
const MAC_CMD_SHIFT: Record<string, string> = {
  a: 'also attaches a file in Notes',
  b: 'also makes the line body text in Notes',
  c: 'also opens the Computer window in Finder',
  d: 'also opens the Desktop folder in Finder',
  f: 'also opens Recents in Finder',
  g: 'is also Find Previous in most apps',
  h: 'also makes the line a heading in Notes',
  i: 'also opens iCloud Drive in Finder',
  j: 'also makes the line a subheading in Notes',
  k: 'also opens the Network window in Finder',
  l: 'also makes the line a checklist in Notes',
  m: 'also makes the line monostyled in Notes',
  n: 'also makes a new folder in Finder and Notes',
  o: 'also opens the Documents folder in Finder',
  p: 'is also Page Setup in most apps',
  q: 'also logs you out of your Mac, after asking',
  r: 'also opens AirDrop in Finder',
  s: 'is also Save As in most apps',
  t: 'also makes the line a title in Notes and reopens a closed tab in Chrome',
  u: 'also checks off a checklist item in Notes',
  w: 'also closes the window in Chrome',
  z: 'is also Redo in most apps'
}

const WIN_CTRL: Record<string, string> = {
  a: 'is also Select All in most apps',
  b: 'is also Bold in most apps',
  c: 'is also Copy in most apps',
  d: 'also bookmarks the page in Chrome and opens Font in Word',
  e: 'also centers the paragraph in Word and searches in Chrome',
  f: 'is also Find in most apps',
  g: 'also finds the next match in Chrome and opens Go To in Word',
  h: 'is also Replace in most apps',
  i: 'is also Italic in most apps',
  j: 'also justifies the paragraph in Word and opens Downloads in Chrome',
  k: 'also adds a link in Word and searches in Chrome',
  l: 'also aligns the paragraph left in Word and jumps to the address bar in Chrome',
  m: 'also indents the paragraph in Word',
  n: 'also opens a new window or document in most apps',
  o: 'is also Open in most apps',
  p: 'is also Print in most apps',
  q: 'also removes paragraph formatting in Word',
  r: 'also reloads the page in Chrome and aligns the paragraph right in Word',
  s: 'is also Save in most apps',
  t: 'also opens a new tab in Chrome and makes a hanging indent in Word',
  u: 'is also Underline in most apps',
  v: 'is also Paste in most apps',
  w: 'also closes the tab or document in most apps',
  x: 'is also Cut in most apps',
  y: 'is also Redo in most apps',
  z: 'is also Undo in most apps'
}

/** C, I, P, X, Y and Z are on none of the pages above. */
const WIN_CTRL_SHIFT: Record<string, string> = {
  a: 'also makes the selected text all capitals in Word',
  b: 'also shows or hides the bookmarks bar in Chrome',
  d: 'also double-underlines the selected text in Word',
  e: 'also turns Track Changes on or off in Word',
  f: 'also opens Font in Word and Excel',
  g: 'also finds the previous match in Chrome',
  h: 'also hides the selected text in Word',
  j: 'also opens developer tools in Chrome',
  k: 'also makes the selected text small capitals in Word',
  l: 'also makes a bulleted list in Word',
  m: 'also removes an indent in Word',
  n: 'also opens an Incognito window in Chrome and makes a new folder in File Explorer',
  o: 'also opens the bookmark manager in Chrome',
  q: 'also changes the selected text to the Symbol font in Word',
  r: 'also reloads the page in Chrome',
  s: 'also opens Apply Styles in Word',
  t: 'also reopens a closed tab in Chrome',
  u: 'also expands the formula bar in Excel',
  v: 'also pastes as plain text in most apps',
  w: 'also closes the window in Chrome'
}

const CAPITAL = 'types a capital letter in a text box'
const MAC_OPTION = 'types a special character in a text box'
const ALTGR = 'types a character on keyboards with an AltGr key, like German or US-International'

/** Every table, for the tests that check the copy itself. */
export const KNOWN_CHORD_PHRASES: readonly string[] = [
  ...Object.values(MAC_CTRL),
  ...Object.values(MAC_CTRL_OPTION),
  'also extends the selection in a text box',
  ...Object.values(MAC_CMD),
  ...Object.values(MAC_CMD_SHIFT),
  ...Object.values(WIN_CTRL),
  ...Object.values(WIN_CTRL_SHIFT),
  CAPITAL,
  MAC_OPTION,
  ALTGR
]

function acts(does: string | undefined): ChordClash | null {
  return does === undefined ? null : { does, types: false }
}

/** What a letter chord already does on this platform, or null when no
 *  source above lists it. F-keys, digits and space are never judged. */
export function chordClash(binding: ParsedBinding, platform: string): ChordClash | null {
  const letter = binding.keyName !== null && /^[a-z]$/.test(binding.keyName) ? binding.keyName : null
  if (letter === null) return null
  const { ctrl, alt, shift, meta } = binding
  if (platform !== 'darwin' && platform !== 'win32') return null
  if (shift && !ctrl && !alt && !meta) return { does: CAPITAL, types: true }
  if (platform === 'darwin') {
    if (alt && !ctrl && !meta) return { does: MAC_OPTION, types: true }
    if (meta && !ctrl && !alt) return acts(shift ? MAC_CMD_SHIFT[letter] : MAC_CMD[letter])
    if (!ctrl || meta) return null
    if (!alt && !shift) return acts(MAC_CTRL[letter])
    if (!alt && shift) return MAC_CTRL_SHIFT.has(letter) ? acts('also extends the selection in a text box') : null
    if (alt && MAC_CTRL_OPTION[letter] !== undefined) {
      return acts(shift ? 'also extends the selection in a text box' : MAC_CTRL_OPTION[letter])
    }
    return null
  }
  // Windows reads Ctrl+Alt as AltGr, with or without Shift.
  if (ctrl && alt && !meta) return { does: ALTGR, types: true }
  if (ctrl && !alt && !meta) return acts(shift ? WIN_CTRL_SHIFT[letter] : WIN_CTRL[letter])
  return null
}

/**
 * The chord murmur suggests instead. On the Mac, Ctrl+Option+Shift and a
 * letter: no page above lists any Ctrl+Option letter but B and F, and
 * with Ctrl held nothing is typed (W for word, T for transform). On
 * Windows, Ctrl+Alt is AltGr, so the letter becomes an F-key that AltGr
 * never types on: no page above lists Ctrl+Alt+Shift with F7 or F8
 * (Excel has Ctrl+Alt+Shift+F9).
 */
export function saferChords(kind: ChordKind, platform: string): string[] {
  if (platform === 'darwin') return [kind === 'fix' ? 'Ctrl+Alt+Shift+W' : 'Ctrl+Alt+Shift+T']
  if (platform === 'win32') return [kind === 'fix' ? 'Ctrl+Alt+Shift+F8' : 'Ctrl+Alt+Shift+F7']
  return []
}

/** The warning for a chord, with only the suggestions this person's
 *  other shortcuts leave free: a modifier-only dictation hotkey like
 *  Ctrl+Alt would turn Ctrl+Alt+Shift+W down. */
export function chordWarning(
  binding: ParsedBinding,
  kind: ChordKind,
  platform: string,
  refused: (chord: string) => boolean = () => false
): ChordWarning | null {
  const clash = chordClash(binding, platform)
  return clash === null ? null : { ...clash, safer: saferChords(kind, platform).filter((chord) => !refused(chord)) }
}
