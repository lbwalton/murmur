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

/** The key codes of a chord's own modifiers, left and right (US-203):
 *  the keys the person presses and releases as part of the chord. */
export function chordModifierCodes(
  binding: ParsedBinding,
  codes: Readonly<Record<'ctrl' | 'alt' | 'shift' | 'meta', readonly number[]>>
): number[] {
  return (['ctrl', 'alt', 'shift', 'meta'] as const).filter((name) => binding[name]).flatMap((name) => [...codes[name]])
}

/** Build a lowercase name to code map from the uiohook UiohookKey enum. */
export function buildKeyMap(uiohookKeys: Record<string, unknown>): KeyMap {
  const map: KeyMap = {}
  for (const [name, code] of Object.entries(uiohookKeys)) {
    if (typeof code === 'number') map[name.toLowerCase()] = code
  }
  return map
}
