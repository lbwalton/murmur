// SPDX-License-Identifier: GPL-3.0-only
// Fix a word (US-184), the flow itself with the keystrokes, the panel
// window and the stores stood in: 1 run at a time, only the question on
// screen can be answered, what the pill says follows what happened, and
// every path that does not fix a word leaves the dictionary alone.
import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  readSelection: vi.fn(),
  insertText: vi.fn(),
  teachPair: vi.fn(),
  hint: vi.fn(),
  cue: vi.fn(),
  appLog: vi.fn(),
  phase: 'idle' as string,
  modifiersUp: 'released' as 'released' | 'held' | 'missed',
  keysUpMs: [] as Array<number | undefined>,
  chords: [] as string[],
  waitThen: null as (() => void) | null,
  on: new Map<string, (...args: unknown[]) => void>(),
  windows: [] as unknown[],
  loads: true,
  takesKeyboard: true,
  last: null as { rawText: string; finalText: string } | null,
  copy: vi.fn(),
  mode: 'paste' as string,
  fixBinding: '',
  settingsListeners: [] as Array<(settings: unknown) => void>
}))

class FakeWindow extends EventEmitter {
  destroyed = false
  shown = false
  focused = false
  sent: Array<[string, unknown]> = []
  webContents = Object.assign(new EventEmitter(), {
    send: (channel: string, payload: unknown) => void this.sent.push([channel, payload]),
    focus: () => undefined,
    getURL: () => 'file:///renderer/fix/index.html'
  })
  constructor(readonly options: Record<string, unknown>) {
    super()
    mocks.windows.push(this)
    queueMicrotask(() => this.webContents.emit(mocks.loads ? 'did-finish-load' : 'did-fail-load'))
  }
  setAlwaysOnTop(): void {}
  loadFile(): Promise<void> {
    return Promise.resolve()
  }
  loadURL(): Promise<void> {
    return Promise.resolve()
  }
  setBounds(): void {}
  isDestroyed(): boolean {
    return this.destroyed
  }
  isFocused(): boolean {
    return this.focused
  }
  show(): void {
    this.shown = true
    this.focused = mocks.takesKeyboard
  }
  focus(): void {}
  hide(): void {
    this.shown = false
    this.focused = false
  }
  destroy(): void {
    this.destroyed = true
    this.emit('closed')
  }
}

vi.mock('electron', () => ({
  BrowserWindow: FakeWindow,
  clipboard: { writeText: mocks.copy },
  screen: {
    getCursorScreenPoint: () => ({ x: 400, y: 300 }),
    getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } })
  }
}))
vi.mock('../insertion', () => ({
  readSelection: mocks.readSelection,
  insertText: mocks.insertText,
  captureClipboard: vi.fn(),
  restoreClipboard: vi.fn()
}))
vi.mock('../learn', () => ({ teachPair: mocks.teachPair }))
vi.mock('../overlay', () => ({ getOverlayPhase: () => mocks.phase, showOverlayHint: mocks.hint }))
vi.mock('../audio', () => ({ playCue: mocks.cue }))
vi.mock('../hotkeys', () => ({
  waitForChordReleased: async (chord: string, ms?: number) => {
    mocks.chords.push(chord)
    mocks.keysUpMs.push(ms)
    mocks.waitThen?.()
    return mocks.modifiersUp
  }
}))
vi.mock('../smoke', () => ({ registerSmokeCheck: vi.fn() }))
vi.mock('../window-watch', () => ({ devRendererUrl: () => undefined, watchWindow: vi.fn(), writeAppLog: mocks.appLog }))
vi.mock('../ipc', () => ({ ipc: { on: (channel: string, fn: (...args: unknown[]) => void) => mocks.on.set(channel, fn) } }))
vi.mock('../settings', () => ({
  getSettings: () => ({ dictionary: [], insertion: { mode: mocks.mode }, learn: { fixBinding: mocks.fixBinding } }),
  updateSettings: vi.fn(),
  onSettingsChanged: (listener: (settings: unknown) => void) => void mocks.settingsListeners.push(listener)
}))
vi.mock('../history', () => ({ eventToPaste: () => mocks.last }))

const { BUILD_AHEAD_MS, KEYS_UP_WAIT_MS, fixWord, initFixWord, destroyFixWindow, spareFixWindow } = await import('./index')

const panel = (): FakeWindow => mocks.windows[mocks.windows.length - 1] as FakeWindow
const asked = (): { id: number; heard: string } => panel().sent[panel().sent.length - 1][1] as { id: number; heard: string }
const settle = (ms = 20): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const logged = (): string => mocks.appLog.mock.calls.map((call) => String(call[0])).join('\n')
const selected = (text: string): void => void mocks.readSelection.mockResolvedValue({ ok: true, text })

beforeEach(() => {
  destroyFixWindow()
  vi.clearAllMocks()
  mocks.windows.length = 0
  mocks.phase = 'idle'
  mocks.modifiersUp = 'released'
  mocks.keysUpMs.length = 0
  mocks.chords.length = 0
  mocks.waitThen = null
  mocks.loads = true
  mocks.takesKeyboard = true
  mocks.last = null
  mocks.mode = 'paste'
  mocks.fixBinding = ''
  mocks.settingsListeners.length = 0
  mocks.copy.mockResolvedValue(undefined)
  selected('shiv on')
  mocks.insertText.mockResolvedValue('inserted')
  mocks.teachPair.mockReturnValue('added')
  initFixWord()
})

describe('the chord, start to finish', () => {
  it('reads the selection, asks in the panel, pastes the spelling and saves the pair', async () => {
    const run = fixWord()
    await vi.waitFor(() => expect(panel()?.shown).toBe(true))
    expect(asked()).toEqual({ id: expect.any(Number), heard: 'shiv on' })
    // The panel is 1 that can take the keyboard, sandboxed, with only its own bridge.
    expect(panel().options).toMatchObject({ frame: false, alwaysOnTop: true, skipTaskbar: true })
    expect(panel().options.webPreferences).toMatchObject({ contextIsolation: true, nodeIntegration: false, sandbox: true })
    mocks.on.get('fix:save')?.({}, asked().id, ' Siobhan ')
    expect(await run).toBe('fixed')
    expect(panel().shown).toBe(false)
    expect(mocks.insertText).toHaveBeenCalledWith('Siobhan')
    expect(mocks.teachPair).toHaveBeenCalledWith({ heard: 'shiv on', written: 'Siobhan' }, undefined)
    expect(mocks.hint).toHaveBeenLastCalledWith('fixed and saved')
    expect(logged()).toContain('[fix] outcome=inserted dictionary=added')
    expect(logged()).not.toMatch(/shiv|Siobhan/i)
  })

  it('saves the transcript\'s own words when cleanup had changed the selected ones', async () => {
    mocks.last = { rawText: 'deploy it on cooper netties tonight please', finalText: 'Deploy it on Coopernetties tonight, please.' }
    selected('Coopernetties')
    expect(await fixWord({ ask: async () => 'Kubernetes' })).toBe('fixed')
    expect(mocks.teachPair).toHaveBeenCalledWith({ heard: 'cooper netties', written: 'Kubernetes' }, undefined)
  })

  it('runs 1 at a time: a second press while the first is still reading the selection does nothing', async () => {
    let release: (value: unknown) => void = () => undefined
    mocks.readSelection.mockReturnValueOnce(new Promise((resolve) => (release = resolve)))
    const first = fixWord({ ask: async () => 'Siobhan' })
    await settle(5)
    expect(await fixWord({ ask: async () => 'Other' })).toBe('busy')
    expect(mocks.readSelection).toHaveBeenCalledTimes(1)
    release({ ok: true, text: 'shiv on' })
    expect(await first).toBe('fixed')
    // And while the panel is up.
    const open = fixWord()
    await vi.waitFor(() => expect(panel()?.shown).toBe(true))
    expect(await fixWord()).toBe('busy')
    mocks.on.get('fix:cancel')?.({}, asked().id)
    expect(await open).toBe('cancelled')
  })

  it('does nothing while a take is recording or processing', async () => {
    for (const phase of ['recording', 'processing']) {
      mocks.phase = phase
      expect(await fixWord({ ask: async () => 'Siobhan' })).toBe('busy')
    }
    expect(mocks.readSelection).not.toHaveBeenCalled()
  })
})

describe('what opens the panel, and what does not', () => {
  it('says to select a word when nothing came back from the copy, and opens nothing', async () => {
    const ask = vi.fn(async () => 'x')
    mocks.readSelection.mockResolvedValue({ ok: false, reason: 'unchanged' })
    expect(await fixWord({ ask })).toBe('empty')
    mocks.readSelection.mockResolvedValue({ ok: false, reason: 'empty' })
    expect(await fixWord({ ask })).toBe('empty')
    expect(mocks.hint.mock.calls.map((call) => call[0])).toEqual(['select a word first', 'select a word first'])
    mocks.readSelection.mockResolvedValue({ ok: false, reason: 'keystroke' })
    expect(await fixWord({ ask })).toBe('unreadable')
    expect(mocks.hint).toHaveBeenLastCalledWith('could not read the selection')
    selected('2 lines\nof text')
    expect(await fixWord({ ask })).toBe('long')
    selected('x'.repeat(81))
    expect(await fixWord({ ask })).toBe('long')
    expect(mocks.hint).toHaveBeenLastCalledWith('select 1 word or a short phrase')
    expect(ask).not.toHaveBeenCalled()
    expect(mocks.insertText).not.toHaveBeenCalled()
    expect(mocks.teachPair).not.toHaveBeenCalled()
    expect(mocks.windows).toHaveLength(0)
  })

  it('waits up to 5 seconds for the chord\'s modifiers to come up before it copies', async () => {
    // LB held Cmd+Option+Shift+W past the old 1 second wait 3 times, and
    // each copy went out as Cmd+Option+Shift+C (US-203).
    expect(KEYS_UP_WAIT_MS).toBe(5_000)
    expect(await fixWord({ ask: async () => 'Siobhan' })).toBe('fixed')
    expect(mocks.keysUpMs).toEqual([5_000])
    expect(mocks.chords).toEqual(['fix'])
  })

  it('copies nothing while the chord is still held, says to let go, and opens nothing', async () => {
    mocks.modifiersUp = 'held'
    const ask = vi.fn(async () => 'Siobhan')
    expect(await fixWord({ ask })).toBe('held')
    expect(mocks.readSelection).not.toHaveBeenCalled()
    expect(mocks.hint).toHaveBeenLastCalledWith('let go of the keys, then try again')
    expect(mocks.cue).toHaveBeenLastCalledWith('error')
    expect(logged()).toContain('[fix] modifiers still held after 5000ms; nothing copied')
    expect(ask).not.toHaveBeenCalled()
    expect(mocks.insertText).not.toHaveBeenCalled()
    expect(mocks.teachPair).not.toHaveBeenCalled()
    expect(mocks.windows).toHaveLength(0)
    // The next press, with the keys let go, runs as usual.
    mocks.modifiersUp = 'released'
    expect(await fixWord({ ask })).toBe('fixed')
  })

  it('copies, opens and says nothing when the press came with a missed key release (US-204)', async () => {
    mocks.modifiersUp = 'missed'
    const ask = vi.fn(async () => 'Siobhan')
    expect(await fixWord({ ask })).toBe('missed')
    expect(mocks.readSelection).not.toHaveBeenCalled()
    expect(mocks.hint).not.toHaveBeenCalled()
    expect(mocks.cue).not.toHaveBeenCalled()
    expect(logged()).toContain('[fix] dropped: its keys were not down')
    expect(ask).not.toHaveBeenCalled()
    expect(mocks.windows).toHaveLength(0)
  })

  it('leaves the app to a take that started while the chord was held', async () => {
    const ask = vi.fn(async () => 'Siobhan')
    for (const phase of ['recording', 'processing']) {
      mocks.hint.mockClear()
      mocks.waitThen = () => {
        mocks.phase = phase
      }
      expect(await fixWord({ ask })).toBe('busy')
      mocks.phase = 'idle'
    }
    mocks.waitThen = null
    expect(logged()).toContain('[fix] gave way to a take phase=recording')
    expect(logged()).toContain('[fix] gave way to a take phase=processing')
    expect(mocks.readSelection).not.toHaveBeenCalled()
    expect(mocks.hint).not.toHaveBeenCalled()
    expect(ask).not.toHaveBeenCalled()
    expect(mocks.windows).toHaveLength(0)
  })
})

describe('answering the panel', () => {
  // The run is handed back in a box: a promise returned from an async
  // function would be waited on, and it ends only with an answer.
  const open = async (): Promise<{ run: Promise<string> }> => {
    const run = fixWord()
    await vi.waitFor(() => expect(panel()?.shown).toBe(true))
    return { run }
  }

  it('takes only the answer to the question on screen, by its own id, and only text of a sane length', async () => {
    const { run } = await open()
    const { id } = asked()
    mocks.on.get('fix:save')?.({}, id + 1, 'Forged')
    mocks.on.get('fix:save')?.({}, String(id), 'Forged')
    mocks.on.get('fix:save')?.({}, id, 7)
    mocks.on.get('fix:save')?.({}, id, 'x'.repeat(121))
    mocks.on.get('fix:cancel')?.({}, id + 1)
    await settle(5)
    expect(panel().shown).toBe(true)
    expect(mocks.insertText).not.toHaveBeenCalled()
    mocks.on.get('fix:save')?.({}, id, 'Siobhan')
    expect(await run).toBe('fixed')
    // An answer that arrives after the question closed changes nothing.
    mocks.on.get('fix:save')?.({}, id, 'Late')
    expect(mocks.insertText).toHaveBeenCalledTimes(1)
  })

  it('closes and changes nothing on Esc, a spelling that is the same, or an empty one', async () => {
    let { run } = await open()
    mocks.on.get('fix:cancel')?.({}, asked().id)
    expect(await run).toBe('cancelled')
    ;({ run } = await open())
    mocks.on.get('fix:save')?.({}, asked().id, 'shiv on')
    expect(await run).toBe('unchanged')
    ;({ run } = await open())
    mocks.on.get('fix:save')?.({}, asked().id, '   ')
    expect(await run).toBe('unchanged')
    expect(mocks.insertText).not.toHaveBeenCalled()
    expect(mocks.teachPair).not.toHaveBeenCalled()
    expect(mocks.hint).not.toHaveBeenCalled()
  })

  it('closes when the panel loses the keyboard: a click in another app, which sends a panel no blur', async () => {
    const { run } = await open()
    await settle(350)
    panel().focused = false
    expect(await run).toBe('cancelled')
    expect(panel().shown).toBe(false)
    expect(mocks.insertText).not.toHaveBeenCalled()
  })

  it('closes when a take starts, so the take never pastes into the panel', async () => {
    const { run } = await open()
    mocks.phase = 'recording'
    expect(await run).toBe('cancelled')
    expect(panel().shown).toBe(false)
  })

  it('gives way to a take that began as Enter was pressed', async () => {
    const { run } = await open()
    mocks.phase = 'processing'
    mocks.on.get('fix:save')?.({}, asked().id, 'Siobhan')
    expect(await run).toBe('cancelled')
    expect(mocks.insertText).not.toHaveBeenCalled()
    expect(mocks.teachPair).not.toHaveBeenCalled()
  })

  it('says so when the panel never gets the keyboard, or its page does not load', async () => {
    mocks.takesKeyboard = false
    expect(await fixWord()).toBe('nofocus')
    expect(mocks.hint).toHaveBeenLastCalledWith('could not open the fix box')
    expect(panel().shown).toBe(false)
    destroyFixWindow()
    mocks.takesKeyboard = true
    mocks.loads = false
    expect(await fixWord()).toBe('nofocus')
    expect(mocks.insertText).not.toHaveBeenCalled()
    // A panel whose page did not load is thrown away: the next press
    // makes a new one, and works.
    const failed = panel()
    expect(failed.destroyed).toBe(true)
    mocks.loads = true
    const run = fixWord()
    await vi.waitFor(() => expect(panel()?.shown).toBe(true))
    expect(panel()).not.toBe(failed)
    mocks.on.get('fix:save')?.({}, asked().id, 'Siobhan')
    expect(await run).toBe('fixed')
  })

  it('does not hang on a page that dies before it loads', async () => {
    mocks.loads = false
    // Neither loaded nor failed: the page's process is gone.
    const quiet = vi.spyOn(globalThis, 'queueMicrotask').mockImplementationOnce(() => undefined)
    const run = fixWord()
    await settle(10)
    panel().webContents.emit('render-process-gone')
    expect(await run).toBe('nofocus')
    quiet.mockRestore()
    expect(await fixWord({ ask: async () => 'Siobhan' })).toBe('fixed')
  })

  it('saves the transcript\'s words for a pair the person typed, whatever its casing', async () => {
    mocks.last = { rawText: 'deploy it on cooper netties tonight please', finalText: 'Deploy it on Coopernetties tonight, please.' }
    for (const typed of ['kubernetes', 'k8s', 'K8s']) {
      mocks.teachPair.mockClear()
      selected('Coopernetties')
      expect(await fixWord({ ask: async () => typed })).toBe('fixed')
      expect(mocks.teachPair).toHaveBeenCalledWith({ heard: 'cooper netties', written: typed }, undefined)
    }
  })

  it('opens a new panel after its page dies, and answers the question that was open', async () => {
    const { run } = await open()
    const dead = panel()
    dead.webContents.emit('render-process-gone')
    expect(await run).toBe('cancelled')
    expect(dead.destroyed).toBe(true)
    const again = await open()
    expect(panel()).not.toBe(dead)
    mocks.on.get('fix:cancel')?.({}, asked().id)
    await again.run
  })
})

describe('what the pill says once a spelling was typed', () => {
  const fix = (): Promise<string> => fixWord({ ask: async () => 'Siobhan' })

  it('says the spelling waits on the clipboard only when it does: copy only mode, or a paste key that could not be pressed', async () => {
    mocks.insertText.mockResolvedValue('copied')
    expect(await fix()).toBe('copied')
    expect(mocks.hint).toHaveBeenLastCalledWith('saved, paste to fix')
    expect(mocks.cue).toHaveBeenLastCalledWith('insert')
  })

  it('says a full dictionary in copy only mode too, and never calls a pair saved that was not', async () => {
    mocks.insertText.mockResolvedValue('copied')
    mocks.teachPair.mockReturnValue('full')
    expect(await fix()).toBe('copied')
    expect(mocks.hint).toHaveBeenLastCalledWith('copied, your dictionary is full')
    mocks.insertText.mockResolvedValue('inserted')
    expect(await fix()).toBe('fixed')
    expect(mocks.hint).toHaveBeenLastCalledWith('fixed, your dictionary is full')
    mocks.teachPair.mockReturnValue('same')
    expect(await fix()).toBe('fixed')
    expect(mocks.hint).toHaveBeenLastCalledWith('fixed')
  })

  it('tells a paste that failed from a save that failed', async () => {
    mocks.insertText.mockRejectedValue(new Error('clipboard refused'))
    expect(await fix()).toBe('error')
    expect(mocks.hint).toHaveBeenLastCalledWith('saved, could not paste')
    expect(mocks.cue).toHaveBeenLastCalledWith('error')
    expect(mocks.teachPair).toHaveBeenCalledTimes(1)
    mocks.insertText.mockResolvedValue('inserted')
    mocks.teachPair.mockImplementation(() => {
      throw new Error('disk full')
    })
    expect(await fix()).toBe('error')
    expect(mocks.hint).toHaveBeenLastCalledWith('fixed, could not save')
    expect(logged()).toContain('[fix] could not save reason=Error')
    expect(logged()).not.toMatch(/shiv|Siobhan|disk full/i)
  })
})

describe('the word is still selected before the paste (US-189)', () => {
  const read = (text: string) => ({ ok: true, text })

  it('reads the selection again once the panel is gone, and pastes when it is the same word after the same trim', async () => {
    const shownAtRead: boolean[] = []
    mocks.readSelection.mockImplementation(async () => {
      shownAtRead.push(mocks.windows.length > 0 && panel().shown)
      return read(shownAtRead.length === 1 ? ' shiv on ' : 'shiv on\n')
    })
    const run = fixWord()
    await vi.waitFor(() => expect(panel()?.shown).toBe(true))
    expect(mocks.readSelection).toHaveBeenCalledTimes(1)
    mocks.on.get('fix:save')?.({}, asked().id, 'Siobhan')
    expect(await run).toBe('fixed')
    // The second copy goes to the app in front, after the panel closed.
    expect(shownAtRead).toEqual([false, false])
    expect(mocks.readSelection).toHaveBeenCalledTimes(2)
    expect(mocks.insertText).toHaveBeenCalledWith('Siobhan')
    expect(mocks.copy).not.toHaveBeenCalled()
  })

  it('pastes nothing when the selection changed, is empty, or cannot be read: the spelling waits on the clipboard and the pair is saved', async () => {
    const seconds = [
      { second: read('shiv onS'), why: 'changed' },
      { second: read('Siobhan shiv on'), why: 'changed' },
      { second: { ok: false, reason: 'unchanged' }, why: 'empty' },
      { second: { ok: false, reason: 'empty' }, why: 'empty' },
      { second: { ok: false, reason: 'keystroke' }, why: 'unreadable' }
    ]
    for (const { second, why } of seconds) {
      vi.clearAllMocks()
      mocks.teachPair.mockReturnValue('added')
      mocks.readSelection.mockResolvedValueOnce(read('shiv on')).mockResolvedValueOnce(second)
      expect(await fixWord({ ask: async () => 'Siobhan' }), why).toBe('unselected')
      expect(mocks.insertText).not.toHaveBeenCalled()
      expect(mocks.copy).toHaveBeenCalledWith('Siobhan')
      expect(mocks.teachPair).toHaveBeenCalledWith({ heard: 'shiv on', written: 'Siobhan' }, undefined)
      expect(mocks.hint).toHaveBeenLastCalledWith('not selected, saved, paste to fix')
      expect(mocks.cue).toHaveBeenLastCalledWith('error')
      expect(logged()).toContain(`[fix] not pasted, selection ${why}`)
      expect(logged()).toContain('[fix] outcome=unselected dictionary=added')
      expect(logged()).not.toMatch(/shiv|Siobhan/i)
    }
  })

  it('says what became of the pair when the word was no longer selected', async () => {
    for (const [taught, said] of [
      ['same', 'not selected, paste to fix'],
      ['full', 'not selected, dictionary is full']
    ] as const) {
      mocks.teachPair.mockReturnValue(taught)
      mocks.readSelection.mockResolvedValueOnce(read('shiv on')).mockResolvedValueOnce(read('other'))
      expect(await fixWord({ ask: async () => 'Siobhan' })).toBe('unselected')
      expect(mocks.hint).toHaveBeenLastCalledWith(said)
    }
    mocks.copy.mockRejectedValueOnce(new Error('clipboard refused'))
    mocks.teachPair.mockReturnValue('added')
    mocks.readSelection.mockResolvedValueOnce(read('shiv on')).mockResolvedValueOnce(read('other'))
    expect(await fixWord({ ask: async () => 'Siobhan' })).toBe('error')
    expect(mocks.hint).toHaveBeenLastCalledWith('saved, could not paste')
  })

  it('reads again only after the app in front has had the keyboard back', async () => {
    let hiddenAt = 0
    let readAt = 0
    const run = fixWord()
    await vi.waitFor(() => expect(panel()?.shown).toBe(true))
    mocks.readSelection.mockImplementation(async () => {
      readAt = Date.now()
      return read('shiv on')
    })
    // The answer hides the panel as it arrives.
    hiddenAt = Date.now()
    mocks.on.get('fix:save')?.({}, asked().id, 'Siobhan')
    expect(await run).toBe('fixed')
    expect(readAt - hiddenAt).toBeGreaterThanOrEqual(100)
  })

  it('gives way to a take that starts during the second read, and saves nothing', async () => {
    mocks.readSelection.mockResolvedValueOnce(read('shiv on')).mockImplementationOnce(async () => {
      mocks.phase = 'recording'
      return read('shiv on')
    })
    expect(await fixWord({ ask: async () => 'Siobhan' })).toBe('cancelled')
    expect(mocks.insertText).not.toHaveBeenCalled()
    expect(mocks.copy).not.toHaveBeenCalled()
    expect(mocks.teachPair).not.toHaveBeenCalled()
    expect(logged()).toContain('[fix] gave way to a take phase=recording')
  })

  it('reads once with copy only on: there is no paste to check', async () => {
    mocks.mode = 'copy'
    mocks.insertText.mockResolvedValue('copied')
    expect(await fixWord({ ask: async () => 'Siobhan' })).toBe('copied')
    expect(mocks.readSelection).toHaveBeenCalledTimes(1)
    expect(mocks.insertText).toHaveBeenCalledWith('Siobhan')
  })

  it('sends the second copy through its own seam when given one, and through the first one when not', async () => {
    const first = async (): Promise<boolean> => true
    const again = async (): Promise<boolean> => true
    await fixWord({ sendCopy: first, sendCopyAgain: again, copyWaitMs: 50, ask: async () => 'Siobhan' })
    expect(mocks.readSelection.mock.calls.map((call) => (call[0] as { sendCopy?: unknown }).sendCopy)).toEqual([first, again])
    expect(mocks.readSelection.mock.calls.every((call) => (call[0] as { waitMs?: number }).waitMs === 50)).toBe(true)
    mocks.readSelection.mockClear()
    await fixWord({ sendCopy: first, ask: async () => 'Siobhan' })
    expect(mocks.readSelection.mock.calls.map((call) => (call[0] as { sendCopy?: unknown }).sendCopy)).toEqual([first, first])
  })
})

describe('the panel, built ahead (US-189)', () => {
  const setBinding = (fixBinding: string, extra: Record<string, unknown> = {}): void => {
    mocks.fixBinding = fixBinding
    for (const listener of mocks.settingsListeners) listener({ dictionary: [], learn: { fixBinding }, ...extra })
  }

  it('is built hidden a few seconds after launch while a chord is set, and the first press opens that panel', async () => {
    destroyFixWindow()
    mocks.settingsListeners.length = 0
    mocks.fixBinding = 'F12'
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      initFixWord()
      vi.advanceTimersByTime(BUILD_AHEAD_MS - 1)
      expect(mocks.windows).toHaveLength(0)
      vi.advanceTimersByTime(1)
      expect(mocks.windows).toHaveLength(1)
      expect(panel().shown).toBe(false)
    } finally {
      vi.useRealTimers()
    }
    await settle(5)
    const built = panel()
    const run = fixWord()
    await vi.waitFor(() => expect(panel()?.shown).toBe(true))
    expect(mocks.windows).toHaveLength(1)
    expect(panel()).toBe(built)
    mocks.on.get('fix:save')?.({}, asked().id, 'Siobhan')
    expect(await run).toBe('fixed')
    // It stays built, hidden, for the next press.
    expect(built.destroyed).toBe(false)
  })

  it('is built when the shortcut is set and destroyed when it is cleared; other settings writes leave it be', async () => {
    setBinding('F12')
    expect(mocks.windows).toHaveLength(1)
    const built = panel()
    setBinding('F12', { dictionary: [{ from: 'a', to: 'b' }] })
    setBinding('Ctrl+Shift+F9')
    expect(mocks.windows).toHaveLength(1)
    setBinding('')
    expect(built.destroyed).toBe(true)
    setBinding('')
    setBinding('F12')
    expect(mocks.windows).toHaveLength(2)
    expect(panel().destroyed).toBe(false)
  })

  it('throws away a built-ahead panel whose page did not load, so the next press tries a new one', async () => {
    mocks.loads = false
    setBinding('F12')
    const failed = panel()
    await settle(5)
    expect(failed.destroyed).toBe(true)
    mocks.loads = true
    const run = fixWord()
    await vi.waitFor(() => expect(panel()?.shown).toBe(true))
    expect(panel()).not.toBe(failed)
    mocks.on.get('fix:cancel')?.({}, asked().id)
    expect(await run).toBe('cancelled')
  })

  it('destroys the panel once the run ends when the shortcut is cleared while it is open', async () => {
    setBinding('F12')
    const built = panel()
    await settle(5)
    const run = fixWord()
    await vi.waitFor(() => expect(built.shown).toBe(true))
    // Clear clicked in settings while the panel is up: the question
    // stays the person's until it ends, then the panel goes.
    setBinding('')
    expect(built.destroyed).toBe(false)
    mocks.on.get('fix:cancel')?.({}, asked().id)
    expect(await run).toBe('cancelled')
    expect(built.destroyed).toBe(true)
    // Set again before a run ends: the panel stays.
    setBinding('F12')
    const next = panel()
    await settle(5)
    const again = fixWord()
    await vi.waitFor(() => expect(next.shown).toBe(true))
    setBinding('')
    setBinding('F12')
    mocks.on.get('fix:cancel')?.({}, asked().id)
    await again
    expect(next.destroyed).toBe(false)
  })

  it('never builds once murmur is quitting', () => {
    mocks.fixBinding = 'F12'
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      destroyFixWindow()
      mocks.settingsListeners.length = 0
      initFixWord()
      destroyFixWindow()
      vi.advanceTimersByTime(BUILD_AHEAD_MS * 2)
      setBinding('Ctrl+Shift+F9')
      expect(mocks.windows).toHaveLength(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps whether a page loaded with its own window: a spare panel that fails or closes never touches the panel in use', async () => {
    setBinding('F12')
    const built = panel()
    await settle(5)
    // Another panel, the way the smoke check makes its own, fails and goes.
    mocks.loads = false
    const spare = spareFixWindow()
    expect(await spare.loaded).toBe(false)
    spare.win.destroy()
    mocks.loads = true
    const run = fixWord()
    await vi.waitFor(() => expect(built.shown).toBe(true))
    expect(built.destroyed).toBe(false)
    // A spare that closes or dies while the question is open leaves it open.
    const other = spareFixWindow()
    other.win.webContents.emit('render-process-gone')
    other.win.destroy()
    await settle(5)
    expect(built.shown).toBe(true)
    const question = built.sent[built.sent.length - 1][1] as { id: number }
    mocks.on.get('fix:save')?.({}, question.id, 'Siobhan')
    expect(await run).toBe('fixed')
  })
})
