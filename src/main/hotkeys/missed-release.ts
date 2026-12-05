// SPDX-License-Identifier: GPL-3.0-only
// The hook can miss a modifier's release (US-204). It keeps its own
// record of which modifiers are down and changes a modifier's bit only
// when that modifier's own event reaches it; on the Mac it also waits on
// murmur's main thread on every key press, and macOS switches a slow key
// tap off for a moment, so a release can be lost. The hook then flags
// the key on every event until it is pressed again, and typing L reads
// as Ctrl+L. This ledger keeps when each modifier went down, asks the
// system which are really down when one has read held too long, releases
// the ones that are up, and ignores the hook's stuck flag for them until
// a real press. Pure: the system's answer, the clock and the release
// path are injected.
import type { KeyEventLike } from './binding'

export type ModifierName = 'ctrl' | 'alt' | 'shift' | 'meta'
export type ModifierState = Record<ModifierName, boolean>
/** The modifiers the system says are down, or null when it cannot say. */
export type ReadModifiers = () => Promise<ModifierState | null>

const NAMES: readonly ModifierName[] = ['ctrl', 'alt', 'shift', 'meta']

/** A modifier held longer than this before another key goes down is
 *  worth asking the system about: a person reaching for a shortcut
 *  presses its key well inside a second. */
export const SUSPECT_AFTER_MS = 1_000
/** At most 1 question to the system in this long. */
export const CHECK_GAP_MS = 1_000
/** After the answer, a release still on its way gets this long to
 *  arrive before the key counts as missed. */
export const SETTLE_MS = 100
/** A copy or paste chord whose modifiers still read down this long
 *  after it fires asks the system whether the hook missed their release. */
export const ASK_WHILE_HELD_MS = 500

// CGEventFlags bits (CGEventTypes.h): kCGEventFlagMaskShift, Control,
// Alternate and Command.
const FLAG_BITS: Record<ModifierName, number> = { shift: 0x20000, ctrl: 0x40000, alt: 0x80000, meta: 0x100000 }

/** The 4 modifiers in a CGEventFlags value as text, or null when the
 *  text is not a whole number. */
export function parseModifierFlags(text: string): ModifierState | null {
  const trimmed = text.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const flags = Number(trimmed)
  if (!Number.isSafeInteger(flags)) return null
  // The bits sit below 2^21, so the low 32 bits hold them all.
  const low = flags % 2 ** 32
  return {
    ctrl: (low & FLAG_BITS.ctrl) !== 0,
    alt: (low & FLAG_BITS.alt) !== 0,
    shift: (low & FLAG_BITS.shift) !== 0,
    meta: (low & FLAG_BITS.meta) !== 0
  }
}

export interface LedgerOptions {
  codes: Readonly<Record<ModifierName, readonly number[]>>
  read: ReadModifiers
  /** Feed a key-up for this code through the path a real one takes. */
  release: (code: number) => void
  /** A missed release was found and cleared. */
  cleared?: () => void
  /** The system repeats a held modifier's key-down (Windows does). Where
   *  it does not (the Mac), a second key-down with no key-up between is a
   *  new press whose release before it was lost. Defaults to true. */
  modifiersRepeat?: boolean
  now?: () => number
  wait?: (ms: number) => Promise<void>
}

export class ModifierLedger {
  private readonly nameOf = new Map<number, ModifierName>()
  /** Modifier key code to when it went down, by the hook's own events. */
  private readonly since = new Map<number, number>()
  /** Modifier key code to its latest key-down, repeats included. */
  private readonly lastDown = new Map<number, number>()
  /** Modifier key codes whose hook bit is stuck after a missed release.
   *  Kept by key, since the hook keeps a bit for each side. */
  private readonly ignored = new Set<number>()
  /** Modifier key code to when a missed release of it was cleared. */
  private readonly clearedAt = new Map<number, number>()
  /** Other keys down now, to tell key repeat from a new press. */
  private readonly pressed = new Set<number>()
  /** The latest key-down's code: the system repeats only the key
   *  pressed last, so a key-up the hook lost cannot silence a key for good. */
  private lastKey: number | null = null
  /** The latest key-down was key repeat. */
  private repeat = false
  /** The hook's flags on its latest event. */
  private flags: ModifierState = { ctrl: false, alt: false, shift: false, meta: false }
  private checking: Promise<void> | null = null
  private lastCheck = Number.NEGATIVE_INFINITY
  private readonly now: () => number
  private readonly wait: (ms: number) => Promise<void>

  constructor(private readonly options: LedgerOptions) {
    for (const name of NAMES) for (const code of options.codes[name]) this.nameOf.set(code, name)
    this.now = options.now ?? Date.now
    this.wait = options.wait ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  }

  /** Record a key-down; returns it without any stuck flag. */
  down(event: KeyEventLike): KeyEventLike {
    this.flags = flagsOf(event)
    if (!this.nameOf.has(event.keycode)) {
      this.repeat = this.lastKey === event.keycode && this.pressed.has(event.keycode)
      this.pressed.add(event.keycode)
    } else {
      this.repeat = this.since.has(event.keycode) && this.options.modifiersRepeat !== false
      const now = this.now()
      this.lastDown.set(event.keycode, now)
      // Key repeat keeps the first press time; where modifiers never
      // repeat, a second key-down is a new press.
      if (!this.since.has(event.keycode) || this.options.modifiersRepeat === false) this.since.set(event.keycode, now)
      // A real press puts the hook's bit for this key back in step.
      this.ignored.delete(event.keycode)
    }
    this.lastKey = event.keycode
    return this.clean(event)
  }

  /** Record a key-up from the hook; returns it without any stuck flag. */
  up(event: KeyEventLike): KeyEventLike {
    this.flags = flagsOf(event)
    this.pressed.delete(event.keycode)
    if (this.nameOf.has(event.keycode)) {
      this.since.delete(event.keycode)
      // A late release, not a lost one: the hook's bit is right again.
      this.ignored.delete(event.keycode)
    }
    return this.clean(event)
  }

  isDown(code: number): boolean {
    return this.since.has(code)
  }

  /** The hook holds this modifier: a press without its release, or a
   *  flag it has not been caught out on. */
  held(name: ModifierName): boolean {
    return this.options.codes[name].some((code) => this.since.has(code)) || (this.flags[name] && !this.stuck(name))
  }

  /** Every one of these modifiers went down, by its own key code,
   *  within SUSPECT_AFTER_MS. */
  fresh(names: readonly ModifierName[]): boolean {
    const now = this.now()
    return names.every((name) => {
      const at = this.pressedAt(name)
      return at !== null && now - at <= SUSPECT_AFTER_MS
    })
  }

  /** A missed release of any of these codes was cleared at or after `at`. */
  clearedSince(codes: readonly number[], at: number): boolean {
    return codes.some((code) => (this.clearedAt.get(code) ?? Number.NEGATIVE_INFINITY) >= at)
  }

  /** Ask the system when one of these modifiers has read held longer
   *  than SUSPECT_AFTER_MS, or is flagged with no press seen. Key repeat
   *  never asks: a letter held through a take would ask every second. */
  sweep(names: readonly ModifierName[]): void {
    if (this.repeat) return
    const now = this.now()
    const suspect = names.some((name) => {
      if (!this.held(name)) return false
      const at = this.pressedAt(name)
      return at === null || now - at > SUSPECT_AFTER_MS
    })
    if (suspect) void this.check()
  }

  /** Ask the system which modifiers are down and clear the ones the
   *  hook still holds that are up. Shares a question in flight and asks
   *  at most once per CHECK_GAP_MS; any failure leaves things as they are. */
  check(): Promise<void> {
    if (this.checking) return this.checking
    if (this.now() - this.lastCheck < CHECK_GAP_MS) return Promise.resolve()
    this.lastCheck = this.now()
    const checking = this.ask().finally(() => {
      if (this.checking === checking) this.checking = null
    })
    this.checking = checking
    return checking
  }

  private async ask(): Promise<void> {
    const askedAt = this.now()
    const real = await this.options.read().catch(() => null)
    if (!real) return
    await this.wait(SETTLE_MS)
    let cleared = false
    for (const name of NAMES) {
      if (real[name] || !this.held(name)) continue
      const all = this.options.codes[name]
      // The answer is older than a press made since the question: that
      // key is down now, whatever the answer says.
      if (all.some((code) => (this.lastDown.get(code) ?? Number.NEGATIVE_INFINITY) >= askedAt)) continue
      const codes = all.filter((code) => this.since.has(code))
      // A flag with no press seen: which side is stuck is unknown.
      const stuck = codes.length > 0 ? codes : all
      const at = this.now()
      for (const code of stuck) {
        this.ignored.add(code)
        this.clearedAt.set(code, at)
      }
      for (const code of codes.length > 0 ? codes : all.slice(0, 1)) {
        this.since.delete(code)
        this.options.release(code)
      }
      cleared = true
    }
    if (cleared) this.options.cleared?.()
  }

  /** The hook's flag for this modifier is not to be believed: a key of
   *  it had a missed release, and no key of it is down now. */
  private stuck(name: ModifierName): boolean {
    const codes = this.options.codes[name]
    return codes.some((code) => this.ignored.has(code)) && !codes.some((code) => this.since.has(code))
  }

  /** When this modifier went down, or null when no press was seen. */
  private pressedAt(name: ModifierName): number | null {
    let first: number | null = null
    for (const code of this.options.codes[name]) {
      const at = this.since.get(code)
      if (at !== undefined && (first === null || at < first)) first = at
    }
    return first
  }

  private clean(event: KeyEventLike): KeyEventLike {
    if (this.ignored.size === 0) return event
    return {
      ...event,
      ctrlKey: event.ctrlKey && !this.stuck('ctrl'),
      altKey: event.altKey && !this.stuck('alt'),
      shiftKey: event.shiftKey && !this.stuck('shift'),
      metaKey: event.metaKey && !this.stuck('meta')
    }
  }
}

function flagsOf(event: KeyEventLike): ModifierState {
  return { ctrl: event.ctrlKey, alt: event.altKey, shift: event.shiftKey, meta: event.metaKey }
}
