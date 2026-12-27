// SPDX-License-Identifier: GPL-3.0-only
// Global hotkey wiring: uiohook events in, dictation start and stop out.
// Rebinding applies live whenever settings change. On macOS uIOhook.start
// needs Accessibility and Input Monitoring permission; a denied start is
// surfaced, never fatal.
import { UiohookKey, uIOhook } from 'uiohook-napi'
import type { Settings } from '../../shared/settings'
import { getSettings, onSettingsChanged } from '../settings'
import { isSmoke, registerSmokeCheck } from '../smoke'
import {
  type KeyEventLike,
  type ParsedBinding,
  buildKeyMap,
  chordModifierCodes,
  chordRefusal,
  isPlainPress,
  isSafeBinding,
  matchesEvent,
  parseBinding
} from './binding'
import { HotkeyDispatcher, type ModifierCodes } from './dispatch'
import type { KeysUp } from './keys-up'
import { type ChordKind, type ChordWarning, chordClash, chordWarning, saferChords } from './known-chords'
import {
  type DictationCallbacks,
  HandsFreeMachine,
  HoldMachine,
  ToggleMachine,
  type TriggerMachine
} from './machines'
import {
  ASK_WHILE_HELD_MS,
  ModifierLedger,
  SUSPECT_AFTER_MS,
  type ModifierName,
  type ModifierState,
  type ReadModifiers
} from './missed-release'
import { readSystemModifiers } from './system-modifiers'

const keyMap = buildKeyMap(UiohookKey as unknown as Record<string, unknown>)

const MODIFIER_CODES: ModifierCodes = {
  ctrl: [UiohookKey.Ctrl, UiohookKey.CtrlRight],
  alt: [UiohookKey.Alt, UiohookKey.AltRight],
  shift: [UiohookKey.Shift, UiohookKey.ShiftRight],
  meta: [UiohookKey.Meta, UiohookKey.MetaRight]
}

let binding: ParsedBinding | null = null
let machine: TriggerMachine | null = null
let dispatcher: HotkeyDispatcher | null = null
let pasteBinding: ParsedBinding | null = null
// Key auto-repeat fires keydown again while the chord is held; the
// paste must land once per press, so the chord latches until its key
// comes back up.
let pasteChordHeld = false
// The fix a word chord (US-184): a press, like paste last, that asks
// how the selected word should be written.
let fixBinding: ParsedBinding | null = null
let fixChordHeld = false
// The note chord is a second dictation trigger with its own machine
// and dispatcher, so hold and toggle behave exactly like the main
// hotkey; the dictation module decides who owns a live session.
let noteBinding: ParsedBinding | null = null
let noteMachine: TriggerMachine | null = null
let noteDispatcher: HotkeyDispatcher | null = null
// The transform chord (US-054): a third trigger, same shape as the note
// chord, whose take becomes an instruction for the selected text.
let transformBinding: ParsedBinding | null = null
let transformMachine: TriggerMachine | null = null
let transformDispatcher: HotkeyDispatcher | null = null
// Latched like the paste chord, so key repeat while a transform take is
// held never counts as a new press of it.
let transformChordHeld = false
// The modifiers the armed chords use: only these are worth asking the
// system about when the hook has read one held too long (US-204).
let watched: ModifierName[] = []
// When each copy or paste chord last fired, and whether its modifiers
// had all just gone down then: a press that came with an old modifier
// whose release turns out to have been missed was typing (US-204).
const chordPresses = new Map<KeyedChord, { at: number; fresh: boolean }>()
// The smoke run answers for the system; it never asks the real one.
let readModifiers: ReadModifiers = isSmoke ? async () => null : readSystemModifiers
// Modifier keys down right now, by key code, as the hook reports them
// and as the system corrects them when it missed a release (US-204). A
// synthetic copy sent while the user still holds a chord's modifiers
// arrives as a different shortcut (Ctrl+Cmd+C is not copy), so the
// chords that copy or paste wait on this first.
const keys = new ModifierLedger({
  codes: MODIFIER_CODES,
  read: () => readModifiers(),
  // Delivered even while a binding is being captured: a release can only
  // end a take, and a dispatcher left holding the key would let Option
  // alone start a Ctrl+Option take later.
  release: (code) => routeKeyUp({ keycode: code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false }),
  modifiersRepeat: process.platform !== 'darwin',
  cleared: () => {
    void import('../window-watch')
      .then(({ writeAppLog }) => writeAppLog('[hotkeys] a missed key release was cleared'))
      .catch(() => undefined)
  }
})
let hookStarted = false
let suppressed = false

/** Pause the global trigger (used while capturing a new binding). */
export function setHotkeysSuppressed(value: boolean): void {
  suppressed = value
}

/** True when a binding string parses AND is safe to arm globally. */
export function isBindingParseable(bindingString: string): boolean {
  const parsed = parseBinding(bindingString, keyMap)
  return parsed !== null && isSafeBinding(parsed)
}

type ChordProblem = 'invalid' | 'needs-key' | 'collides' | null

function chordProblem(bindingString: string, takenStrings: string[]): ChordProblem {
  const parsed = parseBinding(bindingString, keyMap)
  if (!parsed || !isSafeBinding(parsed)) return 'invalid'
  const dictation = parseBinding(getSettings().hotkey.binding, keyMap)
  const taken = takenStrings
    .filter((s) => s !== '')
    .map((s) => parseBinding(s, keyMap))
    .filter((b): b is ParsedBinding => b !== null)
  return chordRefusal(parsed, dictation, taken)
}

/**
 * Why a candidate paste-last chord cannot be saved, or null when it
 * can. Checked against the CURRENT dictation binding and note chord at
 * capture time; apply() re-checks whenever a chord changes, so a later
 * dictation rebind that creates a collision just disarms the chord.
 */
export function pasteBindingProblem(bindingString: string): ChordProblem {
  const s = getSettings()
  return chordProblem(bindingString, [s.notes.binding, s.transform.binding, s.learn.fixBinding])
}

/** Same rules for the note chord, checked against the other chords. */
export function noteBindingProblem(bindingString: string): ChordProblem {
  const s = getSettings()
  return chordProblem(bindingString, [s.hotkey.pasteLastBinding, s.transform.binding, s.learn.fixBinding])
}

/** Same rules for the transform chord, checked against the other chords. */
export function transformBindingProblem(bindingString: string): ChordProblem {
  const s = getSettings()
  return chordProblem(bindingString, [s.hotkey.pasteLastBinding, s.notes.binding, s.learn.fixBinding])
}

/** Same rules for the fix a word chord, checked against the other chords. */
export function fixBindingProblem(bindingString: string): ChordProblem {
  const s = getSettings()
  return chordProblem(bindingString, [s.hotkey.pasteLastBinding, s.notes.binding, s.transform.binding])
}

/** The chords whose action presses copy or paste for the person. */
export type KeyedChord = 'fix' | 'transform' | 'pasteLast'

/** The modifier names a binding holds. */
function modifierNames(bound: ParsedBinding): ModifierName[] {
  return (['ctrl', 'alt', 'shift', 'meta'] as const).filter((name) => bound[name])
}

/**
 * Resolve once a chord's own modifiers are up: 'released', or 'held'
 * when they are still down after timeoutMs (US-203). Only its own: the
 * person presses and releases those as part of the chord, so a stale
 * key outside the chord never holds the copy or paste back. While they
 * read down, the system is asked whether the hook missed their release
 * (US-204); 'missed' means it had, before a press that came with an old
 * modifier, so that press was typing and not the chord. No chord armed,
 * or one without modifiers, has nothing to wait for.
 */
export function waitForChordReleased(chord: KeyedChord, timeoutMs: number): Promise<KeysUp> {
  const bound = chord === 'fix' ? fixBinding : chord === 'transform' ? transformBinding : pasteBinding
  const codes = bound ? chordModifierCodes(bound, MODIFIER_CODES) : []
  const names = bound ? modifierNames(bound) : []
  const press = chordPresses.get(chord)
  const outcome = (): KeysUp => (press && !press.fresh && keys.clearedSince(codes, press.at) ? 'missed' : 'released')
  // By key or by a flag the hook has not been caught out on: a stuck flag
  // with no press seen still waits for the system's answer.
  const held = (): boolean => names.some((name) => keys.held(name))
  if (!hookStarted || !held()) return Promise.resolve(outcome())
  return new Promise((resolve) => {
    const started = Date.now()
    const tick = (): void => {
      const waited = Date.now() - started
      if (!held()) resolve(outcome())
      else if (waited >= timeoutMs) resolve('held')
      else {
        if (waited >= ASK_WHILE_HELD_MS) void keys.check()
        setTimeout(tick, 15)
      }
    }
    tick()
  })
}

/** The chord as it would arm, or null when it must stay disarmed. */
function armChord(raw: string, dictation: ParsedBinding | null, taken: ParsedBinding[]): ParsedBinding | null {
  if (raw === '') return null
  const parsed = parseBinding(raw, keyMap)
  if (!parsed || !isSafeBinding(parsed)) return null
  return chordRefusal(parsed, dictation, taken) === null ? parsed : null
}

export interface HotkeyCallbacks extends DictationCallbacks {
  /** Dictation chord: the second press locked the take, a lone tap expired.
   *  Hands-free applies only when both are given (US-117). */
  lock?: () => void
  discard?: () => void
  pasteLast?: () => void
  /** The fix a word chord was pressed. */
  fixWord?: () => void
  /** The note chord's start and stop: a dictation whose words go to a file. */
  note?: DictationCallbacks & { lock?: () => void; discard?: () => void }
  /** The transform chord's start and stop: a take that edits the selection. */
  transform?: DictationCallbacks
  /** Escape: true when it cancelled a locked take. */
  cancel?: () => boolean
  /** apply() found a locked take mid-rebind: the caller saves it. */
  lockedReset?: () => void
}

/** Everything apply() reads. Any other settings write (a Pro mark's day,
 *  a dismissed line) leaves the chords armed and a live take running;
 *  re-arming used to stop a take in progress on every save. */
function chordsKey(settings: Settings): string {
  return JSON.stringify([
    settings.hotkey.mode,
    settings.hotkey.doubleTap,
    settings.hotkey.binding,
    settings.hotkey.pasteLastBinding,
    settings.notes.binding,
    settings.transform.binding,
    settings.learn.fixBinding
  ])
}
let appliedChords = ''

/** A live take must not leak across a rebind. A hands-free machine
 *  abandons itself; a take it had locked is handed back to be saved. */
function stopLive(m: TriggerMachine | null, stop: () => void, callbacks: HotkeyCallbacks): void {
  if (m instanceof HandsFreeMachine) {
    if (m.abandon() === 'locked') callbacks.lockedReset?.()
  } else if (m?.isActive()) {
    stop()
  }
}

/** Drop every hands-free gesture without callbacks (the take ended elsewhere). */
export function resetHandsFreeGestures(): void {
  for (const m of [machine, noteMachine]) if (m instanceof HandsFreeMachine) m.reset()
}

// The hook's own handlers, so the smoke run can feed them events.
let onKeyDown: ((ev: KeyEventLike) => void) | null = null
let onKeyUp: ((ev: KeyEventLike) => void) | null = null

/** Feed a synthetic event through the hook handlers. No-op outside smoke. */
export function smokeHotkeyEvent(type: 'keydown' | 'keyup', ev: KeyEventLike): void {
  if (!isSmoke) return
  if (type === 'keydown') onKeyDown?.(ev)
  else onKeyUp?.(ev)
}

function apply(settings: Settings, callbacks: HotkeyCallbacks): void {
  appliedChords = chordsKey(settings)
  // A live hold must not leak a stuck recording across a rebind.
  stopLive(machine, callbacks.stop, callbacks)
  stopLive(noteMachine, () => callbacks.note?.stop(), callbacks)
  stopLive(transformMachine, () => callbacks.transform?.stop(), callbacks)
  const handsFree = settings.hotkey.mode === 'hold' && settings.hotkey.doubleTap
  const parsed = parseBinding(settings.hotkey.binding, keyMap)
  // Unsafe bindings (a bare letter would fire on every keystroke) are
  // treated as invalid: the Finish setup card surfaces it, dictation stays off.
  binding = parsed && isSafeBinding(parsed) ? parsed : null
  machine = handsFree && callbacks.lock && callbacks.discard
    ? new HandsFreeMachine(
        { ...callbacks, lock: callbacks.lock, discard: callbacks.discard },
        { cleanRelease: parsed?.code === null }
      )
    : settings.hotkey.mode === 'hold'
      ? new HoldMachine(callbacks)
      : new ToggleMachine(callbacks)
  dispatcher = binding ? new HotkeyDispatcher(binding, machine, MODIFIER_CODES) : null

  // The secondary chords arm only when set and valid against the
  // dictation binding that was just applied and against each other;
  // anything else disarms them. The paste chord is checked first, so
  // a hand-edited duplicate disarms the note chord, never the paste.
  pasteBinding = armChord(settings.hotkey.pasteLastBinding, parsed, [])
  pasteChordHeld = false
  noteBinding = armChord(settings.notes.binding, parsed, pasteBinding ? [pasteBinding] : [])
  noteMachine = null
  noteDispatcher = null
  if (noteBinding && callbacks.note) {
    const note = callbacks.note
    noteMachine =
      handsFree && note.lock && note.discard
        ? new HandsFreeMachine(
            { ...note, lock: note.lock, discard: note.discard },
            { cleanRelease: noteBinding.code === null }
          )
        : settings.hotkey.mode === 'hold'
          ? new HoldMachine(note)
          : new ToggleMachine(note)
    noteDispatcher = new HotkeyDispatcher(noteBinding, noteMachine, MODIFIER_CODES)
  }
  const taken = [pasteBinding, noteBinding].filter((b): b is ParsedBinding => b !== null)
  transformBinding = armChord(settings.transform.binding, parsed, taken)
  transformMachine = null
  transformDispatcher = null
  if (transformBinding && callbacks.transform) {
    transformMachine =
      settings.hotkey.mode === 'hold'
        ? new HoldMachine(callbacks.transform)
        : new ToggleMachine(callbacks.transform)
    transformDispatcher = new HotkeyDispatcher(transformBinding, transformMachine, MODIFIER_CODES)
  }
  // Checked last, so a hand-edited duplicate disarms this chord and
  // never 1 of the older ones.
  fixBinding = armChord(
    settings.learn.fixBinding,
    parsed,
    [pasteBinding, noteBinding, transformBinding].filter((b): b is ParsedBinding => b !== null)
  )
  fixChordHeld = false
  transformChordHeld = false
  const armed = [binding, pasteBinding, noteBinding, transformBinding, fixBinding]
  watched = (['ctrl', 'alt', 'shift', 'meta'] as const).filter((name) => armed.some((b) => b?.[name]))
}

/** A key-up from the hook, or 1 the system says the hook missed. */
function routeKeyUp(event: KeyEventLike): void {
  dispatcher?.keyup(event)
  noteDispatcher?.keyup(event)
  transformDispatcher?.keyup(event)
  if (pasteBinding && event.keycode === pasteBinding.code) pasteChordHeld = false
  if (fixBinding && event.keycode === fixBinding.code) fixChordHeld = false
  if (transformBinding && event.keycode === transformBinding.code) transformChordHeld = false
}

/** Note a copy or paste chord's press, and whether its modifiers had all
 *  just gone down. */
function noteFired(chord: KeyedChord, bound: ParsedBinding): void {
  chordPresses.set(chord, { at: Date.now(), fresh: keys.fresh(modifierNames(bound)) })
}

export interface HotkeysStatus {
  hookStarted: boolean
  bindingValid: boolean
  /** False only when a paste-last chord is saved but disarmed (a later
   *  dictation rebind made it collide, or it stopped parsing); the
   *  settings row must say so instead of showing a dead chord. */
  pasteBindingValid: boolean
  /** Same truth for the note chord. */
  noteBindingValid: boolean
  /** Same truth for the transform chord. */
  transformBindingValid: boolean
  /** Same truth for the fix a word chord. */
  fixBindingValid: boolean
  /** What the saved transform chord already does in the app in front
   *  (US-189), with the chord murmur suggests instead, or null: a
   *  warning on its rows, never a refusal. */
  transformTextKey: ChordWarning | null
  /** Same for the fix a word chord. */
  fixTextKey: ChordWarning | null
}

/** What a saved chord already does on this computer, read from the
 *  setting itself so a chord disarmed for another reason still says it. */
function savedTextKey(bindingString: string, kind: ChordKind): ChordWarning | null {
  const parsed = bindingString === '' ? null : parseBinding(bindingString, keyMap)
  // A suggestion the dictation hotkey or another chord would turn down is left out.
  const refused = (chord: string): boolean =>
    (kind === 'fix' ? fixBindingProblem(chord) : transformBindingProblem(chord)) !== null
  return parsed ? chordWarning(parsed, kind, process.platform, refused) : null
}

/** The suggested chords themselves warn about nothing and arm. */
function saferChordsHold(kind: ChordKind): boolean {
  return saferChords(kind, process.platform).every((chord) => {
    const parsed = parseBinding(chord, keyMap)
    return parsed !== null && isSafeBinding(parsed) && chordClash(parsed, process.platform) === null
  })
}

/** Mac and Windows name a chord's other use; other systems name none. */
const judged = process.platform === 'darwin' || process.platform === 'win32'

function pasteBindingValid(): boolean {
  return getSettings().hotkey.pasteLastBinding === '' || pasteBinding !== null
}

function noteBindingValid(): boolean {
  return getSettings().notes.binding === '' || noteBinding !== null
}

function transformBindingValid(): boolean {
  return getSettings().transform.binding === '' || transformBinding !== null
}

function fixBindingValid(): boolean {
  return getSettings().learn.fixBinding === '' || fixBinding !== null
}

export function initHotkeys(callbacks: HotkeyCallbacks): HotkeysStatus {
  apply(getSettings(), callbacks)
  onSettingsChanged((settings) => {
    if (chordsKey(settings) !== appliedChords) apply(settings, callbacks)
  })

  onKeyDown = (raw) => {
    // Every handler below sees the event without a flag the hook is
    // known to have stuck on (US-204).
    const event = keys.down(raw)
    if (suppressed) return
    // A plain Escape only: with a modifier it is a system shortcut.
    if (event.keycode === UiohookKey.Escape && isPlainPress(event)) callbacks.cancel?.()
    if (transformBinding && matchesEvent(transformBinding, event) && !transformChordHeld) {
      transformChordHeld = true
      noteFired('transform', transformBinding)
    }
    dispatcher?.keydown(event)
    noteDispatcher?.keydown(event)
    transformDispatcher?.keydown(event)
    if (pasteBinding && matchesEvent(pasteBinding, event)) {
      if (!pasteChordHeld) {
        pasteChordHeld = true
        noteFired('pasteLast', pasteBinding)
        callbacks.pasteLast?.()
      }
    }
    if (fixBinding && matchesEvent(fixBinding, event)) {
      if (!fixChordHeld) {
        fixChordHeld = true
        noteFired('fix', fixBinding)
        callbacks.fixWord?.()
      }
    }
    // A modifier read held too long while keys go down: ask the system
    // whether the hook missed its release.
    keys.sweep(watched)
  }
  onKeyUp = (raw) => {
    const event = keys.up(raw)
    if (suppressed) return
    routeKeyUp(event)
  }
  uIOhook.on('keydown', onKeyDown)
  uIOhook.on('keyup', onKeyUp)

  try {
    uIOhook.start()
    hookStarted = true
  } catch {
    // Permission denied or hook unavailable: the app still runs, the
    // permissions flow (US-024) walks the user through granting access.
    hookStarted = false
  }

  // One boot breadcrumb: with this line a dead hook and a silent mic
  // finally read differently in the diagnostics log.
  void import('../window-watch')
    .then(({ writeAppLog }) => {
      writeAppLog(
        `[hotkeys] hookStarted=${hookStarted} bindingValid=${binding !== null} pasteBindingValid=${pasteBindingValid()} noteBindingValid=${noteBindingValid()} transformBindingValid=${transformBindingValid()} fixBindingValid=${fixBindingValid()}`
      )
    })
    .catch(() => undefined)

  registerSmokeCheck('hotkeys', () => {
    // Wiring: binding parsed, machine built, listeners attached.
    const attached = uIOhook.listenerCount('keydown') > 0 && uIOhook.listenerCount('keyup') > 0
    return binding !== null && machine !== null && attached
  })

  registerSmokeCheck('hotkeysRebind', async () => {
    const { updateSettings } = await import('../settings')
    const before = getSettings().hotkey.binding
    updateSettings({ hotkey: { binding: 'Ctrl+Shift+F19' } })
    const rebound = binding !== null && binding.code === keyMap.f19 && binding.ctrl && binding.shift
    updateSettings({ hotkey: { binding: before } })
    const restored = binding !== null && parseBinding(before, keyMap)?.code === binding.code
    return rebound && restored
  })

  registerSmokeCheck('noteChord', async () => {
    // The note chord arms beside the main hotkey under the shared
    // rules: a valid chord builds its own dispatcher, a chord that
    // duplicates the paste chord stays disarmed, and clearing it
    // tears the dispatcher down again.
    const { updateSettings } = await import('../settings')
    const before = getSettings()
    try {
      updateSettings({ hotkey: { pasteLastBinding: 'Ctrl+Shift+F17' }, notes: { binding: 'Ctrl+Shift+F18' } })
      const armed = noteDispatcher !== null && noteBinding?.code === keyMap.f18 && noteBindingValid()
      updateSettings({ notes: { binding: 'Ctrl+Shift+F17' } })
      const refused = noteDispatcher === null && !noteBindingValid() && pasteBinding !== null
      const problem = noteBindingProblem('Ctrl+Shift+F17') === 'collides'
      updateSettings({ notes: { binding: '' } })
      const cleared = noteDispatcher === null && noteBindingValid()
      return armed && refused && problem && cleared
    } finally {
      updateSettings({
        hotkey: { pasteLastBinding: before.hotkey.pasteLastBinding },
        notes: { binding: before.notes.binding }
      })
    }
  })

  registerSmokeCheck('transformChord', async () => {
    // The transform chord arms under the shared rules: a valid chord
    // builds its own dispatcher, one that duplicates the note chord
    // stays disarmed, and clearing it tears the dispatcher down.
    const { updateSettings } = await import('../settings')
    const before = getSettings()
    try {
      updateSettings({
        hotkey: { pasteLastBinding: 'Ctrl+Shift+F17' },
        notes: { binding: 'Ctrl+Shift+F18' },
        transform: { binding: 'Ctrl+Shift+F16' }
      })
      const armed =
        transformDispatcher !== null && transformBinding?.code === keyMap.f16 && transformBindingValid()
      // The other chords now refuse the transform chord's keys.
      const guarded = noteBindingProblem('Ctrl+Shift+F16') === 'collides'
      updateSettings({ transform: { binding: 'Ctrl+Shift+F18' } })
      const refused = transformDispatcher === null && !transformBindingValid() && noteBinding !== null
      const problem = transformBindingProblem('Ctrl+Shift+F17') === 'collides'
      // A transform chord a text box also answers (US-189) still arms,
      // and the status names it from the transform setting itself.
      const safeKey = status().transformTextKey === null
      updateSettings({ transform: { binding: 'Ctrl+T' } })
      const named = status().transformTextKey
      const textKey =
        transformBinding !== null &&
        transformBindingValid() &&
        status().fixTextKey === null &&
        (judged ? named !== null && named.does.length > 0 && named.safer.length === 1 : named === null) &&
        saferChordsHold('transform')
      updateSettings({ transform: { binding: '' } })
      const cleared = transformDispatcher === null && transformBindingValid()
      return armed && refused && problem && guarded && safeKey && textKey && cleared
    } finally {
      updateSettings({
        hotkey: { pasteLastBinding: before.hotkey.pasteLastBinding },
        notes: { binding: before.notes.binding },
        transform: { binding: before.transform.binding }
      })
    }
  })

  registerSmokeCheck('fixChord', async () => {
    // The fix a word chord (US-184) arms under the shared rules: a
    // valid chord arms and fires once per press, however long it is
    // held; the other chords refuse its keys and it refuses theirs; a
    // duplicate of another chord stays disarmed; and clearing it
    // disarms it.
    const { updateSettings } = await import('../settings')
    const before = getSettings()
    const fired = callbacks.fixWord
    let presses = 0
    callbacks.fixWord = () => {
      presses += 1
    }
    try {
      updateSettings({
        hotkey: { pasteLastBinding: 'Ctrl+Shift+F17' },
        notes: { binding: 'Ctrl+Shift+F18' },
        transform: { binding: 'Ctrl+Shift+F16' },
        learn: { fixBinding: 'Ctrl+Shift+F15' }
      })
      const armed = fixBinding?.code === keyMap.f15 && fixBindingValid()
      const press = { keycode: keyMap.f15 as number, ctrlKey: true, shiftKey: true, altKey: false, metaKey: false }
      onKeyDown?.(press)
      onKeyDown?.(press)
      onKeyUp?.(press)
      onKeyDown?.(press)
      onKeyUp?.(press)
      const once = presses === 2
      const guarded =
        noteBindingProblem('Ctrl+Shift+F15') === 'collides' &&
        pasteBindingProblem('Ctrl+Shift+F15') === 'collides' &&
        transformBindingProblem('Ctrl+Shift+F15') === 'collides'
      const problem = fixBindingProblem('Ctrl+Shift+F16') === 'collides' && fixBindingProblem('Ctrl+Shift+F14') === null
      // A chord a text box also answers (US-189) still arms, and the
      // status names what it does there; a safe chord names nothing.
      const safeKey = status().fixTextKey === null
      updateSettings({ learn: { fixBinding: process.platform === 'darwin' ? 'Ctrl+F' : 'Ctrl+K' } })
      const named = status().fixTextKey
      const textKey =
        fixBinding !== null &&
        fixBindingValid() &&
        fixBindingProblem(getSettings().learn.fixBinding) === null &&
        (judged ? named !== null && !named.types && named.safer.length === 1 : named === null) &&
        saferChordsHold('fix')
      updateSettings({ learn: { fixBinding: 'Ctrl+Shift+F18' } })
      const refused = fixBinding === null && !fixBindingValid() && noteBinding !== null
      updateSettings({ learn: { fixBinding: '' } })
      const cleared = fixBinding === null && fixBindingValid()
      return armed && once && guarded && problem && safeKey && textKey && refused && cleared
    } finally {
      callbacks.fixWord = fired
      updateSettings({
        hotkey: { pasteLastBinding: before.hotkey.pasteLastBinding },
        notes: { binding: before.notes.binding },
        transform: { binding: before.transform.binding },
        learn: { fixBinding: before.learn.fixBinding }
      })
    }
  })

  registerSmokeCheck('missedRelease', async () => {
    // A Ctrl and Shift whose release the hook missed (US-204): the
    // system says they are up, so murmur releases them; the paste press
    // that came with them reads as missed, a key typed with the stuck
    // flags fires nothing, and a real press makes the chord work again.
    const { updateSettings } = await import('../settings')
    const before = getSettings()
    const pasteBefore = callbacks.pasteLast
    const readBefore = readModifiers
    let presses = 0
    callbacks.pasteLast = () => {
      presses += 1
    }
    const allUp: ModifierState = { ctrl: false, alt: false, shift: false, meta: false }
    readModifiers = async () => allUp
    const CTRL = UiohookKey.Ctrl as number
    const SHIFT = UiohookKey.Shift as number
    const F17 = keyMap.f17 as number
    // The flags the hook puts on each event: its mask after the event.
    const key = (keycode: number, ctrl: boolean, shift = ctrl): KeyEventLike => ({
      keycode,
      ctrlKey: ctrl,
      shiftKey: shift,
      altKey: false,
      metaKey: false
    })
    const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
    try {
      updateSettings({ hotkey: { pasteLastBinding: 'Ctrl+Shift+F17' } })
      onKeyDown?.(key(CTRL, true, false))
      onKeyDown?.(key(SHIFT, true))
      await wait(SUSPECT_AFTER_MS + 100)
      onKeyDown?.(key(F17, true))
      const fired = presses === 1
      const deadline = Date.now() + 2_000
      while ((keys.isDown(CTRL) || keys.isDown(SHIFT)) && Date.now() < deadline) await wait(20)
      const cleared = !keys.isDown(CTRL) && !keys.isDown(SHIFT)
      onKeyUp?.(key(F17, true))
      const missed = (await waitForChordReleased('pasteLast', 1_000)) === 'missed'
      onKeyDown?.(key(F17, true))
      onKeyUp?.(key(F17, true))
      const quiet = presses === 1
      onKeyDown?.(key(CTRL, true, false))
      onKeyDown?.(key(SHIFT, true))
      onKeyDown?.(key(F17, true))
      const again = presses === 2
      onKeyUp?.(key(F17, true))
      onKeyUp?.(key(SHIFT, true, false))
      onKeyUp?.(key(CTRL, false))
      const released = (await waitForChordReleased('pasteLast', 1_000)) === 'released'
      return fired && cleared && missed && quiet && again && released
    } finally {
      for (const code of [F17, SHIFT, CTRL]) onKeyUp?.(key(code, false))
      readModifiers = readBefore
      callbacks.pasteLast = pasteBefore
      updateSettings({ hotkey: { pasteLastBinding: before.hotkey.pasteLastBinding } })
    }
  })

  registerSmokeCheck('systemModifiers', async () => {
    // On the Mac the system answers which modifiers are down (US-204);
    // elsewhere it has no answer, which changes nothing.
    const answer = await readSystemModifiers()
    return process.platform === 'darwin' ? answer !== null : answer === null
  })

  return status()
}

function status(): HotkeysStatus {
  return {
    hookStarted,
    bindingValid: binding !== null,
    pasteBindingValid: pasteBindingValid(),
    noteBindingValid: noteBindingValid(),
    transformBindingValid: transformBindingValid(),
    fixBindingValid: fixBindingValid(),
    transformTextKey: savedTextKey(getSettings().transform.binding, 'transform'),
    fixTextKey: savedTextKey(getSettings().learn.fixBinding, 'fix')
  }
}

export function stopHotkeys(): void {
  if (hookStarted) {
    uIOhook.stop()
    hookStarted = false
  }
}

/** Live status for the settings surface. */
export function getHotkeysStatus(): HotkeysStatus {
  return status()
}

// ------------------------------------------------------------- capture ---

const NAME_BY_CODE = (() => {
  const map = new Map<number, string>()
  for (const [name, code] of Object.entries(UiohookKey as unknown as Record<string, unknown>)) {
    if (typeof code === 'number' && !map.has(code)) map.set(code, name)
  }
  return map
})()

const MODIFIER_BY_CODE = new Map<number, 'ctrl' | 'alt' | 'shift' | 'meta'>()
for (const name of ['ctrl', 'alt', 'shift', 'meta'] as const) {
  for (const code of MODIFIER_CODES[name]) MODIFIER_BY_CODE.set(code, name)
}

export interface HookCaptureOutcome {
  binding: string | null
  reason?: 'cancelled' | 'needs-modifier'
}

/**
 * Capture a combo straight from the global hook: the exact same event
 * source the runtime trigger uses, so whatever captures here will fire
 * there. Modifiers pressed and released alone become a modifier-only
 * combo; a regular key closes a modified combo immediately; bare typing
 * keys are refused (F-keys exempt). Returns null when the hook is not
 * running (no permission yet); callers fall back to window capture.
 */
export function captureHotkeyViaHook(timeoutMs = 10_000): Promise<HookCaptureOutcome> | null {
  if (!hookStarted) return null
  return new Promise((resolve) => {
    const held = { ctrl: false, alt: false, shift: false, meta: false }
    let sawModifier = false

    const comboString = (keyName: string | null): string => {
      const parts: string[] = []
      if (held.ctrl) parts.push('Ctrl')
      if (held.alt) parts.push('Alt')
      if (held.shift) parts.push('Shift')
      if (held.meta) parts.push('Cmd')
      if (keyName) parts.push(keyName)
      return parts.join('+')
    }

    const finish = (outcome: HookCaptureOutcome): void => {
      uIOhook.off('keydown', onDown)
      uIOhook.off('keyup', onUp)
      clearTimeout(timer)
      resolve(outcome)
    }

    const timer = setTimeout(() => finish({ binding: null, reason: 'cancelled' }), timeoutMs)

    const onDown = (e: { keycode: number }): void => {
      if (e.keycode === UiohookKey.Escape) {
        finish({ binding: null, reason: 'cancelled' })
        return
      }
      const modifier = MODIFIER_BY_CODE.get(e.keycode)
      if (modifier) {
        held[modifier] = true
        sawModifier = true
        return
      }
      const name = NAME_BY_CODE.get(e.keycode)
      if (!name) return
      const anyModifier = held.ctrl || held.alt || held.shift || held.meta
      if (!anyModifier && !/^F\d+$/.test(name)) {
        finish({ binding: null, reason: 'needs-modifier' })
        return
      }
      finish({ binding: comboString(name) })
    }

    const onUp = (e: { keycode: number }): void => {
      const modifier = MODIFIER_BY_CODE.get(e.keycode)
      if (modifier && sawModifier) {
        // Releasing with no regular key pressed: that IS the combo.
        finish({ binding: comboString(null) })
      }
    }

    uIOhook.on('keydown', onDown)
    uIOhook.on('keyup', onUp)
  })
}
