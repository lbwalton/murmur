// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest'
import {
  CHECK_GAP_MS,
  ModifierLedger,
  type ModifierState,
  SETTLE_MS,
  SUSPECT_AFTER_MS,
  parseModifierFlags
} from './missed-release'

const CODES = { ctrl: [29, 3613], alt: [56, 3640], shift: [42, 54], meta: [3675, 3676] }
const L = 38
const CTRL = 29
const ALT = 56

const ev = (keycode: number, mods: Partial<Record<'ctrl' | 'alt' | 'shift' | 'meta', boolean>> = {}) => ({
  keycode,
  ctrlKey: mods.ctrl ?? false,
  altKey: mods.alt ?? false,
  shiftKey: mods.shift ?? false,
  metaKey: mods.meta ?? false
})

const UP: ModifierState = { ctrl: false, alt: false, shift: false, meta: false }

/** A ledger on a hand-moved clock, with the system's answer and the
 *  settle wait under the test's control. */
function rig(answer: ModifierState | null | 'throws' = UP, modifiersRepeat?: boolean) {
  let clock = 1_000_000
  const released: number[] = []
  let clears = 0
  let asked = 0
  let settle: (() => void) | null = null
  const ledger = new ModifierLedger({
    codes: CODES,
    read: async () => {
      asked += 1
      if (answer === 'throws') throw new Error('osascript failed')
      return answer
    },
    release: (code) => released.push(code),
    ...(modifiersRepeat === undefined ? {} : { modifiersRepeat }),
    cleared: () => {
      clears += 1
    },
    now: () => clock,
    wait: (ms) => {
      expect(ms).toBe(SETTLE_MS)
      return new Promise<void>((resolve) => {
        settle = resolve
      })
    }
  })
  return {
    ledger,
    released,
    clears: () => clears,
    asked: () => asked,
    advance: (ms: number) => {
      clock += ms
    },
    time: () => clock,
    /** Let the system's answer arrive, end the settle wait, and let the
     *  ledger act on it. */
    answer: async () => {
      for (let i = 0; i < 20 && !settle; i++) await Promise.resolve()
      settle?.()
      settle = null
      for (let i = 0; i < 20; i++) await Promise.resolve()
    }
  }
}

describe('parseModifierFlags', () => {
  it('reads the 4 modifier bits of a CGEventFlags value', () => {
    expect(parseModifierFlags('0\n')).toEqual(UP)
    expect(parseModifierFlags(String(0x40000))).toEqual({ ...UP, ctrl: true })
    expect(parseModifierFlags(String(0x80000 | 0x100000 | 0x20000))).toEqual({ ctrl: false, alt: true, shift: true, meta: true })
    // Caps Lock and other bits are not modifiers a shortcut holds.
    expect(parseModifierFlags(String(0x10000 | 0x800000 | 0x100))).toEqual(UP)
  })

  it('returns null for anything that is not a number', () => {
    expect(parseModifierFlags('')).toBeNull()
    expect(parseModifierFlags('undefined')).toBeNull()
    expect(parseModifierFlags('execution error')).toBeNull()
    expect(parseModifierFlags('-5')).toBeNull()
  })
})

describe('ModifierLedger', () => {
  it('passes events through untouched while nothing was missed', () => {
    const { ledger } = rig()
    expect(ledger.down(ev(CTRL, { ctrl: true }))).toEqual(ev(CTRL, { ctrl: true }))
    expect(ledger.down(ev(L, { ctrl: true }))).toEqual(ev(L, { ctrl: true }))
    expect(ledger.isDown(CTRL)).toBe(true)
    expect(ledger.up(ev(CTRL))).toEqual(ev(CTRL))
    expect(ledger.isDown(CTRL)).toBe(false)
  })

  it('clears a modifier whose release the hook missed, and ignores its stuck flag after', async () => {
    const r = rig()
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.down(ev(L, { ctrl: true }))
    r.ledger.sweep(['ctrl', 'alt'])
    await r.answer()
    expect(r.asked()).toBe(1)
    expect(r.released).toEqual([CTRL])
    expect(r.clears()).toBe(1)
    expect(r.ledger.isDown(CTRL)).toBe(false)
    // The hook still flags Ctrl on every key; murmur no longer believes it.
    expect(r.ledger.down(ev(L, { ctrl: true }))).toEqual(ev(L))
    expect(r.ledger.down(ev(ALT, { ctrl: true, alt: true }))).toEqual(ev(ALT, { alt: true }))
  })

  it('trusts the flag again once the key is really pressed', async () => {
    const r = rig()
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.sweep(['ctrl'])
    await r.answer()
    expect(r.released).toEqual([CTRL])
    expect(r.ledger.down(ev(CTRL, { ctrl: true }))).toEqual(ev(CTRL, { ctrl: true }))
    expect(r.ledger.down(ev(L, { ctrl: true }))).toEqual(ev(L, { ctrl: true }))
    expect(r.ledger.fresh(['ctrl'])).toBe(true)
  })

  it('leaves a key alone whose real release arrives before the answer settles', async () => {
    const r = rig()
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.sweep(['ctrl'])
    r.ledger.up(ev(CTRL))
    await r.answer()
    expect(r.asked()).toBe(1)
    expect(r.released).toEqual([])
    expect(r.clears()).toBe(0)
  })

  it('changes nothing when the system says the key is down', async () => {
    const r = rig({ ...UP, ctrl: true })
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.sweep(['ctrl'])
    await r.answer()
    expect(r.asked()).toBe(1)
    expect(r.released).toEqual([])
    expect(r.ledger.isDown(CTRL)).toBe(true)
    expect(r.ledger.down(ev(L, { ctrl: true }))).toEqual(ev(L, { ctrl: true }))
  })

  it.each([null, 'throws'] as const)('fails open when the system answers %s', async (answer) => {
    const r = rig(answer)
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.sweep(['ctrl'])
    await r.answer()
    expect(r.asked()).toBe(1)
    expect(r.released).toEqual([])
    expect(r.ledger.down(ev(L, { ctrl: true }))).toEqual(ev(L, { ctrl: true }))
  })

  it('asks only about a watched modifier held past SUSPECT_AFTER_MS', () => {
    const r = rig()
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS - 1)
    r.ledger.sweep(['ctrl'])
    expect(r.asked()).toBe(0)
    r.ledger.down(ev(42, { ctrl: true, shift: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    // Shift is old too, but no shortcut uses it.
    r.ledger.up(ev(CTRL, { shift: true }))
    r.ledger.sweep(['ctrl', 'alt'])
    expect(r.asked()).toBe(0)
    r.ledger.sweep(['shift'])
    expect(r.asked()).toBe(1)
  })

  it('counts a flag the hook reports without a press it sent as old', () => {
    const r = rig()
    r.ledger.down(ev(L, { ctrl: true }))
    r.ledger.sweep(['ctrl'])
    expect(r.asked()).toBe(1)
    expect(r.ledger.fresh(['ctrl'])).toBe(false)
  })

  it('clears a flag-only modifier through its first key code', async () => {
    const r = rig()
    r.ledger.down(ev(L, { ctrl: true }))
    r.ledger.sweep(['ctrl'])
    await r.answer()
    expect(r.released).toEqual([CTRL])
    expect(r.ledger.down(ev(L, { ctrl: true }))).toEqual(ev(L))
  })

  it('asks at most once a gap, and shares a question already asked', async () => {
    const r = rig({ ...UP, ctrl: true })
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.sweep(['ctrl'])
    const shared = r.ledger.check()
    expect(r.asked()).toBe(1)
    await r.answer()
    await shared
    r.advance(CHECK_GAP_MS - 1)
    r.ledger.sweep(['ctrl'])
    expect(r.asked()).toBe(1)
    r.advance(2)
    r.ledger.sweep(['ctrl'])
    expect(r.asked()).toBe(2)
  })

  it('names the codes cleared since a moment, for the chord waits', async () => {
    const r = rig()
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    const pressedAt = r.time()
    expect(r.ledger.fresh(['ctrl'])).toBe(false)
    r.ledger.sweep(['ctrl'])
    await r.answer()
    expect(r.ledger.clearedSince(CODES.ctrl, pressedAt)).toBe(true)
    expect(r.ledger.clearedSince(CODES.alt, pressedAt)).toBe(false)
    r.advance(5)
    expect(r.ledger.clearedSince(CODES.ctrl, r.time())).toBe(false)
  })

  it('calls a modifier fresh only when every one went down within SUSPECT_AFTER_MS', () => {
    const r = rig()
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS - 10)
    r.ledger.down(ev(ALT, { ctrl: true, alt: true }))
    expect(r.ledger.fresh(['ctrl', 'alt'])).toBe(true)
    r.advance(20)
    expect(r.ledger.fresh(['alt'])).toBe(true)
    expect(r.ledger.fresh(['ctrl', 'alt'])).toBe(false)
    expect(r.ledger.fresh(['meta'])).toBe(false)
  })

  it('keeps the first press time through key repeat', () => {
    const r = rig()
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.down(ev(CTRL, { ctrl: true }))
    expect(r.ledger.fresh(['ctrl'])).toBe(false)
  })

  it('never clears a key pressed after the question was asked', async () => {
    // Shift held long while selecting starts a check; the person lets go
    // and goes straight to Ctrl+Option before the answer settles.
    const r = rig()
    r.ledger.down(ev(42, { shift: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.sweep(['shift'])
    r.ledger.up(ev(42))
    r.advance(30)
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.ledger.down(ev(ALT, { ctrl: true, alt: true }))
    await r.answer()
    expect(r.asked()).toBe(1)
    expect(r.released).toEqual([])
    expect(r.ledger.isDown(CTRL)).toBe(true)
    expect(r.ledger.down(ev(L, { ctrl: true, alt: true }))).toEqual(ev(L, { ctrl: true, alt: true }))
  })

  it('takes a second key-down with no key-up between as a new press where modifiers never repeat', () => {
    const r = rig(UP, false)
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.down(ev(CTRL, { ctrl: true }))
    expect(r.ledger.fresh(['ctrl'])).toBe(true)
  })

  it('keeps ignoring a stuck right-side flag after the left key is pressed and let go', async () => {
    const r = rig()
    r.ledger.down(ev(3613, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.sweep(['ctrl'])
    await r.answer()
    expect(r.released).toEqual([3613])
    // The hook's right-side bit stays stuck; the left key is really used.
    expect(r.ledger.down(ev(CTRL, { ctrl: true }))).toEqual(ev(CTRL, { ctrl: true }))
    expect(r.ledger.down(ev(L, { ctrl: true }))).toEqual(ev(L, { ctrl: true }))
    expect(r.ledger.up(ev(CTRL, { ctrl: true }))).toEqual(ev(CTRL))
    expect(r.ledger.held('ctrl')).toBe(false)
    expect(r.ledger.down(ev(L, { ctrl: true }))).toEqual(ev(L))
  })

  it('reads a flag the hook has not been caught out on as held', () => {
    const r = rig()
    r.ledger.down(ev(L, { ctrl: true }))
    expect(r.ledger.held('ctrl')).toBe(true)
    r.ledger.up(ev(L))
    expect(r.ledger.held('ctrl')).toBe(false)
  })

  it('never asks on key repeat, so a letter held through a take asks once', async () => {
    const r = rig({ ...UP, ctrl: true })
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.down(ev(L, { ctrl: true }))
    r.ledger.sweep(['ctrl'])
    expect(r.asked()).toBe(1)
    await r.answer()
    for (let i = 0; i < 40; i++) {
      r.advance(100)
      r.ledger.down(ev(L, { ctrl: true }))
      r.ledger.sweep(['ctrl'])
    }
    expect(r.asked()).toBe(1)
    // A new press of the letter asks again once the gap has passed.
    r.ledger.up(ev(L, { ctrl: true }))
    r.ledger.down(ev(L, { ctrl: true }))
    r.ledger.sweep(['ctrl'])
    expect(r.asked()).toBe(2)
  })

  it('takes a letter whose key-up was lost as a new press once another key went down', async () => {
    const r = rig({ ...UP, ctrl: true })
    r.ledger.down(ev(CTRL, { ctrl: true }))
    r.advance(SUSPECT_AFTER_MS + 1)
    r.ledger.down(ev(L, { ctrl: true }))
    r.ledger.sweep(['ctrl'])
    await r.answer()
    r.advance(CHECK_GAP_MS + 1)
    r.ledger.down(ev(ALT + 1, { ctrl: true }))
    r.ledger.up(ev(ALT + 1, { ctrl: true }))
    r.advance(CHECK_GAP_MS + 1)
    r.ledger.down(ev(L, { ctrl: true }))
    r.ledger.sweep(['ctrl'])
    expect(r.asked()).toBe(2)
  })
})
