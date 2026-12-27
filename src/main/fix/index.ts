// SPDX-License-Identifier: GPL-3.0-only
// Fix a word (US-184): select a word murmur got wrong in any app, press
// the chord, and type how it should be written. murmur pastes the
// spelling over the selection and saves the pair to the dictionary, so
// the word comes out right from then on.
//
// The order is the guarantee. The selection is read first, through the
// same copy keystroke Transform uses, and the clipboard is the person's
// again before the panel opens. Nothing is saved or pasted until they
// press Enter. The pair goes to the dictionary on this computer and
// nowhere else, and the log gets outcomes, never the words.
//
// The panel is the 1 murmur window that takes the keyboard while
// another app is in front. On macOS it is a panel that does not
// activate murmur, so the other app stays in front with its selection
// and gets the keyboard back when the panel closes. On Windows a
// window that closes hands focus back to the one before it. With
// copy only on, or when the paste key cannot be pressed, the spelling
// waits on the clipboard and the pair is saved all the same. murmur
// cannot see whether an app took a paste: where one does not, the pair
// is still saved and the word is the person's to fix by hand.
//
// US-189: the panel is built ahead while a chord is set, so the first
// press opens it as fast as later ones, and the paste goes only over
// the word the panel opened with. Before it, murmur reads the
// selection again with the same copy; typing while the panel came up,
// or anything else that moved the selection, leaves the spelling on
// the clipboard instead of beside the word.
import { join } from 'node:path'
import { BrowserWindow, clipboard, screen } from 'electron'
import { KEYS_UP_WAIT_MS } from '../hotkeys/keys-up'
import { FIX_HINTS, type Fix, type Taught, fixHint, heardInTranscript, selectionToFix, typedFix } from '../../shared/learn'
import type { Settings } from '../../shared/settings'
import { playCue } from '../audio'
import {
  type InsertOutcome,
  type SelectionRead,
  captureClipboard,
  insertText,
  readSelection,
  restoreClipboard
} from '../insertion'
import { ipc } from '../ipc'
import { MAX_NAME_CHARS, boundedText } from '../ipc-rules'
import { teachPair } from '../learn'
import { getOverlayPhase, showOverlayHint } from '../overlay'
import { getSettings, onSettingsChanged, updateSettings } from '../settings'
import { registerSmokeCheck } from '../smoke'
import { devRendererUrl, watchWindow, writeAppLog } from '../window-watch'

const WIDTH = 440
const HEIGHT = 112
/** How long the panel waits for an answer before it closes itself. */
const ASK_TIMEOUT_MS = 120_000
/** How long the app in front gets to take the keyboard back. */
const FOCUS_RETURN_MS = process.platform === 'darwin' ? 120 : 250

export { KEYS_UP_WAIT_MS }

export type FixOutcome =
  | 'fixed'
  | 'copied'
  /** The word was no longer selected when the spelling was ready: the
   *  spelling waits on the clipboard and the pair is saved (US-189). */
  | 'unselected'
  | 'cancelled'
  | 'unchanged'
  | 'unreadable'
  | 'empty'
  | 'long'
  /** The chord's modifiers were still down when the wait ran out, so
   *  nothing was copied (US-203). */
  | 'held'
  /** The press came with a modifier whose release the hook had missed:
   *  typing, not the chord, so nothing was copied or said (US-204). */
  | 'missed'
  | 'busy'
  /** The panel came up and never got the keyboard. */
  | 'nofocus'
  | 'error'

let fixWindow: BrowserWindow | null = null
/** Whether each panel's page loaded: a page that did not cannot ask.
 *  Kept per window (US-189), so a spare panel (the smoke check's own)
 *  that fails or closes can never make the press wait on a page that
 *  is gone and throw the good panel away. */
const pageLoaded = new WeakMap<BrowserWindow, Promise<boolean>>()
let sequence = 0
/** The question on screen, and the panel that asked it: only that
 *  panel closing or dying answers it. */
let asking: { id: number; win: BrowserWindow; answer: (written: string | null) => void } | null = null
let shownAt = 0
const BLUR_GRACE_MS = 300
/** True from the chord press until its run ends: a second press
 *  while the first is still reading the selection does nothing. */
let running = false
/** How often an open panel checks that it still has the keyboard and
 *  that no take has started. */
const PANEL_CHECK_MS = 150
/** How long after launch the panel is built ahead (US-189): after the
 *  windows murmur opens at startup, before anyone reaches for it. */
export const BUILD_AHEAD_MS = 3_000
let buildTimer: ReturnType<typeof setTimeout> | null = null
/** Set on the quit path: nothing builds a panel after it. */
let disposed = false
/** The chord was cleared while a run was going: the panel goes when
 *  the run ends, so the question on screen stays the person's. */
let clearAfterRun = false

function createFixWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    // A panel takes the keyboard without bringing murmur to the front.
    type: process.platform === 'darwin' ? 'panel' : undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/fix.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  win.setAlwaysOnTop(true, 'floating')
  watchWindow(win, 'fix')
  // A page that died cannot ask: the panel goes, and the next press
  // of the chord opens a new one.
  win.webContents.on('render-process-gone', () => {
    if (asking?.win === win) asking.answer(null)
    if (!win.isDestroyed()) win.destroy()
  })
  // A page that fails, dies, or is closed before it loads has not
  // loaded: the wait for it must end, or the chord would hang on it.
  pageLoaded.set(
    win,
    new Promise((resolve) => {
      win.webContents.once('did-finish-load', () => resolve(true))
      win.webContents.once('did-fail-load', () => resolve(false))
      win.webContents.once('render-process-gone', () => resolve(false))
      win.once('closed', () => resolve(false))
    })
  )
  const devServer = devRendererUrl()
  // A panel destroyed before its page finishes (the chord cleared at
  // once, a quit) rejects the load; the loaded promise already says so.
  const loading = devServer ? win.loadURL(`${devServer}/fix/index.html`) : win.loadFile(join(__dirname, '../renderer/fix/index.html'))
  void loading.catch(() => undefined)
  // Clicking away is a no. A blur in the instant the panel comes up is
  // the window system settling, not the person.
  win.on('blur', () => {
    if (asking?.win === win && Date.now() - shownAt > BLUR_GRACE_MS) asking.answer(null)
  })
  win.on('closed', () => {
    if (asking?.win === win) asking.answer(null)
    if (fixWindow === win) fixWindow = null
  })
  return win
}

/** A panel of its own, never the one the chord uses: the smoke check
 *  loads its page in one. */
export function spareFixWindow(): { win: BrowserWindow; loaded: Promise<boolean> } {
  const win = createFixWindow()
  return { win, loaded: pageLoaded.get(win) ?? Promise.resolve(false) }
}

/**
 * Keep the panel ready while a chord is set (US-189): built, hidden,
 * with its page loaded, so the first press opens it at once. A panel
 * that is already there is left be, so the many settings writes that
 * do not touch the chord change nothing. Clearing the chord destroys
 * it. A panel whose page did not load is thrown away, and the next
 * press builds a new one.
 */
function syncPanel(binding: string): void {
  if (disposed) return
  clearAfterRun = false
  if (binding === '') {
    if (running || asking !== null) clearAfterRun = true
    else if (fixWindow && !fixWindow.isDestroyed()) fixWindow.destroy()
    return
  }
  if (fixWindow && !fixWindow.isDestroyed()) return
  const win = createFixWindow()
  fixWindow = win
  void pageLoaded.get(win)?.then((ok) => {
    if (!ok && !win.isDestroyed()) win.destroy()
  })
}

function place(win: BrowserWindow): void {
  const point = screen.getCursorScreenPoint()
  const area = screen.getDisplayNearestPoint(point).workArea
  const x = Math.min(Math.max(point.x - WIDTH / 2, area.x + 8), area.x + area.width - WIDTH - 8)
  // Under the pointer, or over it when there is no room below.
  const below = point.y + 24
  const y = below + HEIGHT <= area.y + area.height - 8 ? below : Math.max(point.y - HEIGHT - 24, area.y + 8)
  win.setBounds({ x: Math.round(x), y: Math.round(y), width: WIDTH, height: HEIGHT })
}

/** What the panel came back with: a spelling, a no, or no keyboard. */
type Answer = { written: string } | 'closed' | 'nofocus'

/** Show the panel for 1 word and wait for the answer. */
async function askInPanel(heard: string): Promise<Answer> {
  if (!fixWindow || fixWindow.isDestroyed()) fixWindow = createFixWindow()
  const win = fixWindow
  if (!(await (pageLoaded.get(win) ?? false)) || win.isDestroyed()) {
    // A panel whose page did not load is thrown away, so the next press
    // tries with a new one.
    if (!win.isDestroyed()) win.destroy()
    return 'nofocus'
  }
  const id = ++sequence
  return new Promise((resolve) => {
    const timer = setTimeout(() => asking?.id === id && asking.answer(null), ASK_TIMEOUT_MS)
    let hadKeyboard = false
    // Every so often while the panel is up: a take that starts would
    // paste into the panel, which has the keyboard, so the panel closes
    // and the take goes where it was meant to. And a panel that has
    // lost the keyboard (a click in another app, which on macOS sends
    // a panel no blur) closes too.
    const check = setInterval(() => {
      if (asking?.id !== id) return
      if (getOverlayPhase() === 'recording') return asking.answer(null)
      if (win.isDestroyed()) return asking.answer(null)
      if (win.isFocused()) hadKeyboard = true
      else if (Date.now() - shownAt > BLUR_GRACE_MS) asking.answer(null)
    }, PANEL_CHECK_MS)
    asking = {
      id,
      win,
      answer: (written) => {
        if (asking?.id !== id) return
        asking = null
        clearTimeout(timer)
        clearInterval(check)
        if (!win.isDestroyed()) win.hide()
        resolve(written !== null ? { written } : hadKeyboard || win.isDestroyed() ? 'closed' : 'nofocus')
      }
    }
    place(win)
    win.webContents.send('fix:ask', { id, heard })
    shownAt = Date.now()
    // show() hands a panel the keyboard without bringing murmur itself
    // to the front, so the app with the selection stays there.
    win.show()
    if (process.platform !== 'darwin') win.focus()
    win.webContents.focus()
    if (win.isFocused()) hadKeyboard = true
  })
}

/** The pair as the dictionary should hold it. The dictionary hears the
 *  transcript, so when the selection is part of the newest take, the
 *  heard side is the transcript's own words for it. */
async function forDictionary(fix: Fix): Promise<Fix> {
  try {
    const { eventToPaste } = await import('../history')
    const last = eventToPaste()
    if (last && last.rawText !== '' && last.finalText.includes(fix.heard)) {
      // The person typed this pair, so it is theirs to make: only the
      // heard side is looked for, never judged.
      const inTranscript = heardInTranscript(last.rawText, last.finalText, fix.heard, fix.written, true)
      if (inTranscript !== null) return { heard: inTranscript, written: fix.written }
    }
  } catch {
    // History is a help here, never a need.
  }
  return fix
}

export interface FixDeps {
  /** Test seams: the copy keystroke, the panel, and who hears the new list. */
  sendCopy?: () => Promise<boolean>
  /** The copy that checks the word is still selected before the paste
   *  (US-189); sendCopy when not given. */
  sendCopyAgain?: () => Promise<boolean>
  copyWaitMs?: number
  /** How long the copy waits for the chord's modifiers to come up. */
  keysUpWaitMs?: number
  ask?: (heard: string) => Promise<string | null>
  /** The paste, for tests of what the pill says when it fails. */
  insert?: (text: string) => Promise<InsertOutcome>
  /** The save, for the same. */
  teach?: (fix: Fix) => Taught
  changed?: (settings: Settings) => void
}

function say(hint: string, good: boolean): void {
  showOverlayHint(hint)
  playCue(good ? 'insert' : 'error')
}

/** Run the chord once. Every path that does not fix a word leaves the
 *  selection and the dictionary exactly as they were. */
export async function fixWord(deps: FixDeps = {}): Promise<FixOutcome> {
  if (running || asking !== null) return 'busy'
  const phase = getOverlayPhase()
  if (phase === 'recording' || phase === 'processing') {
    writeAppLog(`[fix] gave way to a take phase=${phase}`)
    return 'busy'
  }
  running = true
  try {
    return await runFix(deps)
  } finally {
    running = false
    if (clearAfterRun) syncPanel('')
  }
}

async function runFix(deps: FixDeps): Promise<FixOutcome> {
  // A copy sent while the chord's modifiers are still down arrives as
  // another shortcut (Cmd+Option+Shift+C is not copy), and the app hands
  // back nothing. So the copy waits for them to come up, and the panel
  // opens when the person lets go; a chord still held at the end of the
  // wait copies nothing and says so (US-203). A press that came with a
  // modifier the hook had wrongly kept down was typing: nothing is
  // copied and nothing is said (US-204).
  const { waitForChordReleased } = await import('../hotkeys')
  const keysUpMs = deps.keysUpWaitMs ?? KEYS_UP_WAIT_MS
  const keysUp = await waitForChordReleased('fix', keysUpMs)
  if (keysUp === 'missed') {
    writeAppLog('[fix] dropped: its keys were not down; the hook had missed a release')
    return 'missed'
  }
  if (keysUp === 'held') {
    writeAppLog(`[fix] modifiers still held after ${keysUpMs}ms; nothing copied`)
    say(FIX_HINTS.held, false)
    return 'held'
  }
  // A take can start while the chord is held; its words, not the panel,
  // get the app in front.
  const phase = getOverlayPhase()
  if (phase === 'recording' || phase === 'processing') {
    writeAppLog(`[fix] gave way to a take phase=${phase}`)
    return 'busy'
  }

  const selection: SelectionRead = await readSelection({
    ...(deps.sendCopy ? { sendCopy: deps.sendCopy } : {}),
    ...(deps.copyWaitMs !== undefined ? { waitMs: deps.copyWaitMs } : {})
  })
  if (!selection.ok) {
    // Nothing came back from the copy: nothing is selected, or the app
    // does not let it be copied. Only a copy key that could not be
    // pressed at all is murmur's own failure to read.
    const unsent = selection.reason === 'keystroke'
    writeAppLog(`[fix] selection unreadable reason=${selection.reason}`)
    say(unsent ? FIX_HINTS.unreadable : FIX_HINTS.select, false)
    return unsent ? 'unreadable' : 'empty'
  }
  const heard = selectionToFix(selection.text)
  if (heard === null) {
    writeAppLog(`[fix] selection refused chars=${selection.text.length}`)
    say(FIX_HINTS.long, false)
    return 'long'
  }

  let answer: Answer
  if (deps.ask) {
    const typed = await deps.ask(heard)
    answer = typed === null ? 'closed' : { written: typed }
  } else {
    answer = await askInPanel(heard)
  }
  if (answer === 'nofocus') {
    writeAppLog('[fix] the panel never got the keyboard')
    say(FIX_HINTS.nofocus, false)
    return 'nofocus'
  }
  if (answer === 'closed') {
    writeAppLog('[fix] closed without a spelling')
    return 'cancelled'
  }
  const fix = typedFix(heard, answer.written)
  if (fix === null) {
    writeAppLog('[fix] spelling unchanged')
    return 'unchanged'
  }

  // A take began as Enter was pressed: its words own the next paste.
  const busy = getOverlayPhase()
  if (busy === 'recording' || busy === 'processing') {
    writeAppLog(`[fix] gave way to a take phase=${busy}`)
    return 'cancelled'
  }
  // The app in front takes the keyboard back, then the paste replaces
  // the word, once a second copy shows it is still selected there
  // (US-189). With copy only on nothing is pasted, so nothing is read.
  await new Promise((resolve) => setTimeout(resolve, deps.ask ? 0 : FOCUS_RETURN_MS))
  const still = getSettings().insertion.mode === 'copy' ? 'same' : await selectedNow(heard, deps)
  // The second copy can wait up to its full window: a take that began
  // meanwhile owns the next paste too.
  const later = getOverlayPhase()
  if (later === 'recording' || later === 'processing') {
    writeAppLog(`[fix] gave way to a take phase=${later}`)
    return 'cancelled'
  }
  let outcome: InsertOutcome | 'unselected'
  if (still !== 'same') {
    writeAppLog(`[fix] not pasted, selection ${still}`)
    try {
      await clipboard.writeText(fix.written)
      outcome = 'unselected'
    } catch {
      outcome = 'error'
    }
  } else {
    try {
      outcome = await (deps.insert ?? insertText)(fix.written)
    } catch {
      outcome = 'error'
    }
  }
  let taught: Taught | 'failed'
  try {
    taught = deps.teach ? deps.teach(fix) : teachPair(await forDictionary(fix), deps.changed)
  } catch (error) {
    writeAppLog(`[fix] could not save reason=${(error as Error | null)?.name ?? 'error'}`)
    taught = 'failed'
  }
  writeAppLog(`[fix] outcome=${outcome} dictionary=${taught}`)
  // The pill says what happened to the word, then to the pair.
  const good = outcome !== 'error' && outcome !== 'unselected' && taught !== 'failed'
  say(fixHint(outcome, taught), good)
  if (outcome === 'error' || taught === 'failed') return 'error'
  if (outcome === 'unselected') return 'unselected'
  return outcome === 'inserted' ? 'fixed' : 'copied'
}

/** Whether the word the panel opened with is still what is selected,
 *  by the same copy and the same trim as the first read. */
async function selectedNow(heard: string, deps: FixDeps): Promise<'same' | 'changed' | 'empty' | 'unreadable'> {
  const sendCopy = deps.sendCopyAgain ?? deps.sendCopy
  const again = await readSelection({
    ...(sendCopy ? { sendCopy } : {}),
    ...(deps.copyWaitMs !== undefined ? { waitMs: deps.copyWaitMs } : {})
  })
  if (!again.ok) return again.reason === 'keystroke' ? 'unreadable' : 'empty'
  return selectionToFix(again.text) === heard ? 'same' : 'changed'
}

/** The quit path: a window left alive would hold the quit open. */
export function destroyFixWindow(): void {
  // Nothing builds a panel after this: not the launch timer, not a
  // settings write that lands while murmur quits.
  disposed = true
  if (buildTimer) clearTimeout(buildTimer)
  buildTimer = null
  // The window goes first: its closing answers an open question as
  // closed, never as a panel that could not get the keyboard.
  if (fixWindow && !fixWindow.isDestroyed()) fixWindow.destroy()
  asking?.answer(null)
  fixWindow = null
}

export function initFixWord(): void {
  disposed = false
  // The panel is built ahead while a chord is set (US-189): a few
  // seconds after launch, then whenever the chord is set or cleared.
  if (buildTimer) clearTimeout(buildTimer)
  buildTimer = setTimeout(() => {
    buildTimer = null
    syncPanel(getSettings().learn.fixBinding)
  }, BUILD_AHEAD_MS)
  buildTimer.unref?.()
  let chord = getSettings().learn.fixBinding
  onSettingsChanged((settings) => {
    if (settings.learn.fixBinding === chord) return
    chord = settings.learn.fixBinding
    syncPanel(chord)
  })

  // Only the question on screen can be answered, and only by its own id.
  ipc.on('fix:save', (_event, id: unknown, written: unknown) => {
    const text = boundedText(written, MAX_NAME_CHARS)
    if (asking !== null && id === asking.id && text !== null) asking.answer(text)
  })
  ipc.on('fix:cancel', (_event, id: unknown) => {
    if (asking !== null && id === asking.id) asking.answer(null)
  })

  registerSmokeCheck('fixWord', async () => {
    // The whole chord short of the keystrokes and the panel on screen,
    // against the real settings store and clipboard: a selected word
    // and a typed spelling save the pair and tell the window, the
    // spelling waits on the clipboard (smoke never pastes), a spelling
    // that changes nothing and a closed panel save nothing, a selection
    // that cannot be read or runs to 2 lines never opens the panel, the
    // panel's page loads, and the log holds outcomes and no words.
    // US-189: the second read before the paste goes through its own
    // seam: a matching read keeps the outcome, a changed one leaves the
    // spelling on the clipboard and still saves the pair; the panel is
    // built when the chord is set and gone when it is cleared.
    const { clipboard } = await import('electron')
    const { buildDiagnosticsReport } = await import('../diagnostics')
    const before = getSettings().dictionary
    const insertionBefore = getSettings().insertion.mode
    // Everything on the clipboard, pictures included, goes back after.
    const clipboardBefore = await captureClipboard()
    const select = (text: string) => async (): Promise<boolean> => {
      await clipboard.writeText(text)
      return true
    }
    try {
      updateSettings({ dictionary: [], insertion: { mode: 'paste' } })
      let told: Settings | null = null
      let asked = ''
      const fixed = await fixWord({
        sendCopy: select(' smokefixheard '),
        sendCopyAgain: select('smokefixheard\n'),
        ask: async (heard) => {
          asked = heard
          return 'SmokeFixWritten'
        },
        changed: (settings) => {
          told = settings
        }
      })
      const saved = getSettings().dictionary
      const onClipboard = await clipboard.readText()
      const same = await fixWord({ sendCopy: select('smokefixheard'), ask: async (heard) => heard })
      const closed = await fixWord({ sendCopy: select('smokefixother'), ask: async () => null })
      let opened = false
      const ask = async (): Promise<string | null> => {
        opened = true
        return 'x'
      }
      const dead = await fixWord({ sendCopy: async () => true, copyWaitMs: 150, ask })
      const lines = await fixWord({ sendCopy: select('2 lines\nof text'), ask })
      // The word moved while the panel was up: nothing pasted, the
      // spelling on the clipboard, the pair saved.
      const moved = await fixWord({
        sendCopy: select('smokefixmoved'),
        sendCopyAgain: select('smokefixmovedSmokeFixMovedTo'),
        ask: async () => 'SmokeFixMovedTo'
      })
      const movedClipboard = await clipboard.readText()
      const movedSaved = getSettings().dictionary.some((entry) => entry.from === 'smokefixmoved' && entry.to === 'SmokeFixMovedTo')
      // The panel's own page, loaded hidden in a spare window.
      const spare = spareFixWindow()
      const pageReady =
        (await spare.loaded) === true &&
        spare.win.webContents.getURL().endsWith('/fix/index.html') &&
        (await spare.win.webContents.executeJavaScript("document.getElementById('fix-written') !== null && typeof window.murmurFix?.save === 'function'")) === true
      spare.win.destroy()
      // Built ahead while a chord is set, gone when it is cleared.
      const chordBefore = getSettings().learn.fixBinding
      updateSettings({ learn: { fixBinding: '' } })
      const noneWhenClear = fixWindow === null
      updateSettings({ learn: { fixBinding: 'Ctrl+Shift+F14' } })
      const built = fixWindow as BrowserWindow | null
      const builtLoaded = built !== null && (await (pageLoaded.get(built) ?? false)) && !built.isDestroyed() && !built.isVisible()
      updateSettings({ learn: { fixBinding: '' } })
      const goneWhenCleared = built !== null && built.isDestroyed() && fixWindow === null
      updateSettings({ learn: { fixBinding: chordBefore } })
      const log = buildDiagnosticsReport()
      return (
        fixed === 'copied' &&
        asked === 'smokefixheard' &&
        saved.length === 1 &&
        saved[0].from === 'smokefixheard' &&
        saved[0].to === 'SmokeFixWritten' &&
        (told as Settings | null)?.dictionary.length === 1 &&
        onClipboard === 'SmokeFixWritten' &&
        same === 'unchanged' &&
        closed === 'cancelled' &&
        dead === 'empty' &&
        lines === 'long' &&
        !opened &&
        moved === 'unselected' &&
        movedClipboard === 'SmokeFixMovedTo' &&
        movedSaved &&
        getSettings().dictionary.length === 2 &&
        pageReady &&
        noneWhenClear &&
        builtLoaded &&
        goneWhenCleared &&
        log.includes('[fix] outcome=copied dictionary=added') &&
        log.includes('[fix] not pasted, selection changed') &&
        log.includes('[fix] outcome=unselected dictionary=added') &&
        !/smokefix/i.test(log)
      )
    } finally {
      updateSettings({ dictionary: before, insertion: { mode: insertionBefore } })
      if (clipboardBefore.items.length > 0 || clipboardBefore.text) await restoreClipboard(clipboardBefore)
      else clipboard.clear()
    }
  })
}
