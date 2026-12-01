// SPDX-License-Identifier: GPL-3.0-only
// The Shortcuts section of settings (US-164): every key combo murmur
// listens for on 1 screen. The 5 you can set are the same settings
// their own sections show (Dictation, Notes, Transform, Dictionary), so a change
// in either place is a change in both; the built-in keys are listed to
// read, not to set (LB's pick, 2026-11-11).
import { useState } from 'react'
import type { HotkeysStatus, SettingsApi } from '../../preload/settings'
import { DEFAULT_SETTINGS, type Settings } from '../../shared/settings'
import { Group, Row, Section, jumpToRow } from './controls'

const bridge = (): SettingsApi => window.murmur

export type ShortcutKind = 'dictation' | 'pasteLast' | 'note' | 'transform' | 'fix'

export interface Shortcut {
  kind: ShortcutKind
  /** The kind as it reads in a row id. */
  slug: string
  label: string
  desc: string
  /** The saved combo; empty when none is set. */
  binding: string
  /** Saved but not listening: it clashes with another, or no longer parses. */
  disarmed: boolean
  /** A saved Fix a word or Transform chord that text boxes also answer
   *  (US-189): what to say on its row, or null. */
  warn: string | null
  /** The row in its own section, and that section's name. */
  home: { anchor: string; name: string }
}

/** The 5 shortcuts a person can set, in the order they are used. */
export function shortcutsOf(settings: Settings, hotkeys: HotkeysStatus | null): Shortcut[] {
  const off = (binding: string, valid: boolean | undefined): boolean => binding !== '' && valid === false
  return [
    {
      kind: 'dictation',
      slug: 'dictation',
      label: 'Dictation',
      desc: settings.hotkey.mode === 'hold' ? 'Hold it and speak.' : 'Tap it to start, tap again to stop.',
      binding: settings.hotkey.binding,
      disarmed: off(settings.hotkey.binding, hotkeys?.bindingValid),
      warn: null,
      home: { anchor: 'row-hotkey', name: 'Dictation' }
    },
    {
      kind: 'pasteLast',
      slug: 'paste-last',
      label: 'Paste last dictation',
      desc: 'Pastes your newest dictation again, wherever your cursor is.',
      binding: settings.hotkey.pasteLastBinding,
      disarmed: off(settings.hotkey.pasteLastBinding, hotkeys?.pasteBindingValid),
      warn: null,
      home: { anchor: 'row-paste-last-dictation', name: 'Dictation' }
    },
    {
      kind: 'note',
      slug: 'note',
      label: 'Note',
      desc: 'Hold it and speak: the words go to your notes folder instead of your cursor.',
      binding: settings.notes.binding,
      disarmed: off(settings.notes.binding, hotkeys?.noteBindingValid),
      warn: null,
      home: { anchor: 'row-note-chord', name: 'Notes' }
    },
    {
      kind: 'transform',
      slug: 'transform',
      label: 'Transform',
      desc: 'Select text in any app, hold it, and say what to do.',
      binding: settings.transform.binding,
      disarmed: off(settings.transform.binding, hotkeys?.transformBindingValid),
      warn: textKeyWarning(settings.transform.binding, hotkeys?.transformTextKey ?? null, otherChords(settings, 'transform')),
      home: { anchor: 'row-transform-chord', name: 'Transform' }
    },
    {
      kind: 'fix',
      slug: 'fix-word',
      label: 'Fix a word',
      desc: 'Select a word murmur got wrong, press it, and type how it should be written.',
      binding: settings.learn.fixBinding,
      disarmed: off(settings.learn.fixBinding, hotkeys?.fixBindingValid),
      warn: textKeyWarning(settings.learn.fixBinding, hotkeys?.fixTextKey ?? null, otherChords(settings, 'fix')),
      home: { anchor: 'row-fix-word-chord', name: 'Dictionary' }
    }
  ]
}

type TextKeyUse = NonNullable<HotkeysStatus['fixTextKey']>

/** What a text-key chord also does in the app in front (US-189). */
const TEXT_KEY_DOES: Record<TextKeyUse, string> = {
  moves: 'also moves the cursor in a text box',
  selects: 'also changes the selection in a text box',
  deletes: 'also deletes text in a text box',
  edits: 'also edits text in a text box',
  scrolls: 'also scrolls a text box',
  menu: 'is also a menu key in most apps',
  app: 'is also a key most apps use, like find or select all'
}

/**
 * The warning on a Fix a word or Transform chord that a text box also
 * answers (US-189), or null. murmur only listens to keys, so the app in
 * front gets the chord as well. Only Windows chords come back as `app`,
 * so that is how the safer chord is picked: F12 opens developer tools
 * in Chrome and Edge and Save As in Office on Windows.
 */
export function textKeyWarning(binding: string, use: TextKeyUse | null, taken: readonly string[] = []): string | null {
  if (binding === '' || use === null) return null
  // A chord another shortcut already has would be turned down, so it
  // is never the one suggested.
  const busy = new Set(taken.map((b) => b.toLowerCase()))
  const free = (use === 'app' ? ['Ctrl+Shift+F9'] : ['Ctrl+Shift+F9', 'F12']).filter((b) => !busy.has(b.toLowerCase()))
  const safer = free.length > 0 ? `${free.join(' or ')} is safer` : 'A modifier plus an F-key is safer'
  return `${binding} ${TEXT_KEY_DOES[use]}, so the app in front acts on it too and can drop your selection before murmur reads it. ${safer}; you can keep it if it works for you.`
}

/** The combos the other shortcuts hold, for the chord of this kind. */
export function otherChords(settings: Settings, kind: 'transform' | 'fix'): string[] {
  return [
    settings.hotkey.binding,
    settings.hotkey.pasteLastBinding,
    settings.notes.binding,
    kind === 'fix' ? settings.transform.binding : settings.learn.fixBinding
  ].filter((b) => b !== '')
}

/** What to say when a capture is turned down. */
export function captureProblem(reason: string | undefined): string {
  if (reason === 'needs-modifier') {
    return 'single letters would fire while typing; add Ctrl, Alt, Shift, or Cmd (F-keys can stand alone)'
  }
  if (reason === 'needs-key') return 'this one needs a regular key too, like Ctrl+F12; modifiers alone fire by accident'
  if (reason === 'collides') {
    return 'that combo contains your dictation hotkey or is already another shortcut here; pick a different one'
  }
  return 'not captured; click and try again, Esc cancels'
}

/** The settings change that clears 1 shortcut. Dictation goes back to
 *  its default instead: murmur cannot run without that one. */
export function clearedShortcut(kind: ShortcutKind): Partial<Settings> {
  if (kind === 'dictation') return { hotkey: { binding: DEFAULT_SETTINGS.hotkey.binding } as Settings['hotkey'] }
  if (kind === 'pasteLast') return { hotkey: { pasteLastBinding: '' } as Settings['hotkey'] }
  if (kind === 'note') return { notes: { binding: '' } as Settings['notes'] }
  if (kind === 'fix') return { learn: { fixBinding: '' } as Settings['learn'] }
  return { transform: { binding: '' } as Settings['transform'] }
}

export function ShortcutsSection(props: {
  settings: Settings
  hotkeys: HotkeysStatus | null
  onUpdate: (partial: Partial<Settings>) => Promise<void>
  onRefresh: () => Promise<unknown>
}): React.JSX.Element {
  const [capturing, setCapturing] = useState<ShortcutKind | null>(null)
  const [problem, setProblem] = useState<{ kind: ShortcutKind; why: string } | null>(null)
  const mac = navigator.platform.toLowerCase().includes('mac')
  const shortcuts = shortcutsOf(props.settings, props.hotkeys)

  const capture = async (kind: ShortcutKind): Promise<void> => {
    if (capturing) return
    setCapturing(kind)
    setProblem(null)
    try {
      const result = await bridge().captureHotkey(kind)
      if (result.ok) await props.onRefresh()
      else setProblem({ kind, why: captureProblem(result.reason) })
    } finally {
      setCapturing(null)
    }
  }

  const handsFree = props.settings.hotkey.mode === 'hold' && props.settings.hotkey.doubleTap

  return (
    <Section id="shortcuts" title="Shortcuts" sub="Every key combo murmur listens for, in 1 place.">
      <Group id="shortcuts-yours" title="yours to set">
        {shortcuts.map((s) => {
          const said = problem?.kind === s.kind ? problem.why : null
          const canClear = s.kind === 'dictation' ? s.binding !== DEFAULT_SETTINGS.hotkey.binding : s.binding !== ''
          return (
            // A second view of a setting its own section owns: search
            // lists the setting once, there.
            <div className="row" id={`row-shortcut-${s.slug}`} data-mirror="" key={s.kind}>
              <div className="row-text">
                <div className="row-label">{s.label}</div>
                <div className="row-desc">
                  {said ??
                    (s.disarmed
                      ? 'Not listening: it clashes with another shortcut here, or no longer parses. Capture a new one.'
                      : s.desc)}
                </div>
                {s.warn && (
                  <div className="row-warn" id={`row-shortcut-${s.slug}-warn`}>
                    {s.warn}
                  </div>
                )}
                <div className="row-also">
                  also under{' '}
                  <button
                    className="link-btn"
                    aria-label={`${s.label}, under ${s.home.name}`}
                    onClick={() => jumpToRow(s.home.anchor, { tone: 'glow', focusControl: true })}
                  >
                    {s.home.name}
                  </button>
                </div>
              </div>
              <div className="row-control">
                <div className="inline">
                  <button
                    className={`field capture ${capturing === s.kind ? 'capture-live' : ''}`}
                    aria-label={`${s.label} shortcut, ${s.binding === '' ? 'not set' : s.binding}. Click to change.`}
                    aria-describedby={s.warn ? `row-shortcut-${s.slug}-warn` : undefined}
                    onClick={() => void capture(s.kind)}
                  >
                    {capturing === s.kind ? 'press keys…' : s.binding === '' ? 'not set' : s.binding}
                  </button>
                  {canClear && (
                    <button
                      className={s.kind === 'dictation' ? 'btn' : 'btn btn-remove'}
                      aria-label={s.kind === 'dictation' ? 'Reset the dictation shortcut' : `Clear the ${s.label} shortcut`}
                      onClick={() => {
                        setProblem(null)
                        void props.onUpdate(clearedShortcut(s.kind))
                      }}
                    >
                      {s.kind === 'dictation' ? 'Reset' : 'Clear'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </Group>

      <Group id="shortcuts-built-in" title="built in" sub="Keys murmur always uses. These cannot be changed.">
        <Row
          label="Hands-free"
          anchor="row-shortcut-hands-free"
          keywords="double tap lock"
          desc={
            handsFree
              ? 'Tap the dictation or note shortcut twice to keep talking without holding it. Tap once more to stop.'
              : 'Off. Turn on Double-tap for hands-free under Dictation, with Trigger on Hold to talk.'
          }
        >
          <span className="mono-dim">{handsFree ? 'double-tap' : 'off'}</span>
        </Row>
        <Row
          label="Cancel a hands-free take"
          anchor="row-shortcut-cancel"
          keywords="escape esc stop discard"
          desc="The take waits on Home to retry. Esc also backs out while murmur is capturing a new shortcut."
        >
          <span className="mono-dim">Esc</span>
        </Row>
        <Row
          label="Zoom the murmur window"
          anchor="row-shortcut-zoom"
          keywords="bigger smaller text size magnify"
          desc="Bigger, smaller, and back to normal size."
        >
          <span className="mono-dim">{mac ? 'Cmd +, Cmd −, Cmd 0' : 'Ctrl +, Ctrl −, Ctrl 0'}</span>
        </Row>
      </Group>
    </Section>
  )
}
