// SPDX-License-Identifier: GPL-3.0-only
// Hotkey binding strings ('Ctrl+Space', 'Alt+F19') parsed against an
// injected key map so this module stays pure and unit-testable; the
// wiring layer supplies the real uiohook key codes.

export interface ParsedBinding {
  /** Key code, or null for a modifier-only combo like Ctrl+Alt. */
  code: number | null
  /** Lowercase key name for code bindings, informational. */
  keyName: string | null
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
}

/** Lowercase key name to platform key code. */
export type KeyMap = Record<string, number>

export interface KeyEventLike {
  keycode: number
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

const MODIFIER_ALIASES: Record<string, 'ctrl' | 'alt' | 'shift' | 'meta'> = {
  ctrl: 'ctrl',
  control: 'ctrl',
  alt: 'alt',
  option: 'alt',
  shift: 'shift',
  meta: 'meta',
  cmd: 'meta',
  command: 'meta',
  super: 'meta',
  win: 'meta'
}

/**
 * Parse a binding string. The last part may itself be a modifier, which
 * makes a modifier-only combo (Ctrl+Alt, Cmd+Shift, or a lone Ctrl).
 * Returns null when any part is unknown.
 */
export function parseBinding(binding: string, keyMap: KeyMap): ParsedBinding | null {
  const parts = binding
    .split('+')
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p.length > 0)
  if (parts.length === 0) return null

  const parsed: ParsedBinding = {
    code: null,
    keyName: null,
    ctrl: false,
    alt: false,
    shift: false,
    meta: false
  }
  for (const part of parts.slice(0, -1)) {
    const modifier = MODIFIER_ALIASES[part]
    if (!modifier) return null
    parsed[modifier] = true
  }

  const last = parts[parts.length - 1]
  const lastModifier = MODIFIER_ALIASES[last]
  if (lastModifier) {
    parsed[lastModifier] = true
    return parsed
  }
  const code = keyMap[last]
  if (code === undefined) return null
  parsed.code = code
  parsed.keyName = last
  return parsed
}

/**
 * A binding is safe to arm globally when it cannot fire during ordinary
 * typing: modifier combos always qualify, keyed bindings need a modifier
 * unless the key is a function key (F1 to F24).
 */
export function isSafeBinding(binding: ParsedBinding): boolean {
  if (binding.code === null) return true
  if (binding.ctrl || binding.alt || binding.shift || binding.meta) return true
  return binding.keyName !== null && /^f([1-9]|1[0-9]|2[0-4])$/.test(binding.keyName)
}

/** Two bindings that would fire on the same event. */
export function sameBinding(a: ParsedBinding, b: ParsedBinding): boolean {
  return a.code === b.code && a.ctrl === b.ctrl && a.alt === b.alt && a.shift === b.shift && a.meta === b.meta
}

/**
 * Rules for the secondary chords (paste-last, note), which ride a hook
 * that only listens and can never swallow keys. A chord must carry a
 * regular key (a modifier-only tap fires by accident too easily), its
 * modifiers must not contain a modifier-only dictation binding (holding
 * the chord would start a recording before the key lands), and it must
 * not be the dictation binding or another chord outright.
 */
export function chordRefusal(
  chord: ParsedBinding,
  dictationBinding: ParsedBinding | null,
  taken: readonly ParsedBinding[] = []
): 'needs-key' | 'collides' | null {
  if (chord.code === null) return 'needs-key'
  if (dictationBinding) {
    if (dictationBinding.code === null) {
      const names = ['ctrl', 'alt', 'shift', 'meta'] as const
      const contains = names.every((name) => !dictationBinding[name] || chord[name])
      if (contains) return 'collides'
    } else if (sameBinding(chord, dictationBinding)) {
      return 'collides'
    }
  }
  if (taken.some((other) => sameBinding(chord, other))) return 'collides'
  return null
}

/**
 * What a chord already does in the app in front (US-189). The hook only
 * listens, so the app gets the key too: a Fix a word or Transform chord
 * that a text box answers can move the cursor or drop the selection
 * before murmur's copy reads it (Ctrl+F on a Mac, 2026-11-25). This is
 * a warning, never a refusal: the chord stays armed and the person may
 * keep it.
 */
export type TextKeyUse = 'moves' | 'selects' | 'deletes' | 'edits' | 'scrolls' | 'menu' | 'app'

/** The Ctrl keys in AppKit's StandardKeyBinding.dict, by what each does:
 *  moveToBeginningOfParagraph (A), moveBackward (B), deleteForward (D),
 *  moveToEndOfParagraph (E), moveForward (F), deleteBackward (H),
 *  deleteToEndOfParagraph (K), centerSelectionInVisibleArea (L),
 *  moveDown (N), insertNewlineIgnoringFieldEditor (O), moveUp (P),
 *  transpose (T), pageDown (V), yank (Y). */
const MAC_CTRL: Record<string, TextKeyUse> = {
  a: 'moves',
  b: 'moves',
  d: 'deletes',
  e: 'moves',
  f: 'moves',
  h: 'deletes',
  k: 'deletes',
  l: 'scrolls',
  n: 'moves',
  o: 'edits',
  p: 'moves',
  t: 'edits',
  v: 'moves',
  y: 'edits'
}
/** Ctrl+Shift in the same file: the same moves, growing the selection. */
const MAC_CTRL_SHIFT = new Set(['a', 'b', 'e', 'f', 'n', 'p', 'v'])
/** Ctrl+Option: a word back or forward (B, F), with Shift selecting. */
const MAC_CTRL_OPTION = new Set(['b', 'f'])

export function textKeyUse(binding: ParsedBinding, platform: string): TextKeyUse | null {
  const letter = binding.keyName !== null && /^[a-z]$/.test(binding.keyName) ? binding.keyName : null
  if (letter === null) return null
  const { ctrl, alt, shift, meta } = binding
  if (platform === 'darwin') {
    if (meta && !ctrl && !alt && !shift) return 'menu'
    if (!ctrl || meta) return null
    if (!alt && !shift) return MAC_CTRL[letter] ?? null
    if (!alt && shift) return MAC_CTRL_SHIFT.has(letter) ? 'selects' : null
    if (alt && MAC_CTRL_OPTION.has(letter)) return shift ? 'selects' : 'moves'
    return null
  }
  if (platform === 'win32') return ctrl && !alt && !shift && !meta ? 'app' : null
  return null
}

/** Exact match for keyed bindings: the bound key with exactly the bound modifiers. */
export function matchesEvent(binding: ParsedBinding, event: KeyEventLike): boolean {
  return (
    binding.code !== null &&
    event.keycode === binding.code &&
    event.ctrlKey === binding.ctrl &&
    event.altKey === binding.alt &&
    event.shiftKey === binding.shift &&
    event.metaKey === binding.meta
  )
}

/** A key pressed with no modifier held, by the event's own flags. Escape
 *  cancels a hands-free take only this way: Cmd+Option+Escape is Force
 *  Quit on the Mac and Ctrl+Escape opens Start on Windows. */
export function isPlainPress(event: KeyEventLike): boolean {
  return !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey
}

/** Build a lowercase name to code map from the uiohook UiohookKey enum. */
export function buildKeyMap(uiohookKeys: Record<string, unknown>): KeyMap {
  const map: KeyMap = {}
  for (const [name, code] of Object.entries(uiohookKeys)) {
    if (typeof code === 'number') map[name.toLowerCase()] = code
  }
  return map
}
