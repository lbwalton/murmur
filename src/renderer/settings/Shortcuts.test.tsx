// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import type { HotkeysStatus } from '../../preload/settings'
import { KNOWN_CHORD_PHRASES, type ChordWarning } from '../../main/hotkeys/known-chords'
import { DEFAULT_SETTINGS, type Settings } from '../../shared/settings'
import { AlsoInShortcuts, Row } from './controls'
import { ShortcutsSection, captureProblem, clearedShortcut, shortcutsOf, textKeyWarning } from './Shortcuts'
import { TransformPanel } from './TransformPanel'

const read = (name: string): string => readFileSync(join(__dirname, name), 'utf8')
const base: Settings = {
  ...DEFAULT_SETTINGS,
  hotkey: { ...DEFAULT_SETTINGS.hotkey, mode: 'hold', doubleTap: true, pasteLastBinding: 'Ctrl+F12' },
  notes: { ...DEFAULT_SETTINGS.notes, binding: 'Ctrl+Alt+N' },
  transform: { ...DEFAULT_SETTINGS.transform, binding: '' }
}
const allGood = {
  hookStarted: true,
  bindingValid: true,
  pasteBindingValid: true,
  noteBindingValid: true,
  transformBindingValid: true,
  fixBindingValid: true,
  transformTextKey: null,
  fixTextKey: null
} as HotkeysStatus
const draw = (settings: Settings, hotkeys = allGood): string =>
  renderToStaticMarkup(
    <ShortcutsSection settings={settings} hotkeys={hotkeys} onUpdate={async () => undefined} onRefresh={async () => undefined} />
  )

describe('the way back to Shortcuts (US-165)', () => {
  it('links each shortcut\'s own row to its row under Shortcuts', () => {
    const homes: Array<[string, string, string]> = [
      ['App.tsx', 'anchor="row-hotkey"', '<AlsoInShortcuts slug="dictation" label="Dictation" />'],
      ['App.tsx', 'label="Paste last dictation"', '<AlsoInShortcuts slug="paste-last" label="Paste last dictation" />'],
      ['NotesPanel.tsx', 'anchor="row-note-chord"', '<AlsoInShortcuts slug="note" label="Note" />'],
      ['TransformPanel.tsx', 'anchor="row-transform-chord"', '<AlsoInShortcuts slug="transform" label="Transform" />']
    ]
    for (const [file, row, link] of homes) {
      const source = read(file)
      const at = source.indexOf(row)
      expect(at).toBeGreaterThan(-1)
      // The link sits in that row's own opening tag.
      const open = source.lastIndexOf('<Row', at)
      expect(source.slice(open, source.indexOf('<div className="inline">', at))).toContain(link)
      expect(source.slice(open + 1, at)).not.toContain('<Row')
    }
    // Search reads the label and the description, never this line.
    expect(read('SettingsRail.tsx')).not.toContain('row-also')
    // Every slug a link names is a row the Shortcuts section draws.
    const slugs = shortcutsOf(DEFAULT_SETTINGS, null).map((s) => s.slug)
    expect(slugs).toEqual(['dictation', 'paste-last', 'note', 'transform', 'fix-word'])
  })

  it('draws the link as its own line after the description', () => {
    const html = renderToStaticMarkup(
      <Row label="Note chord" desc="Hold it and speak." also={<AlsoInShortcuts slug="note" label="Note" />}>
        <span />
      </Row>
    )
    expect(html).toContain('<div class="row-desc">Hold it and speak.</div><div class="row-also">also under')
    expect(html).toContain('aria-label="Note, under Shortcuts"')
    expect(html).toContain('>Shortcuts</button>, with every other shortcut')
    expect(read('controls.tsx')).toContain("jumpToRow(`row-shortcut-${props.slug}`, { tone: 'glow', focusControl: true })")
  })
})

describe('Shortcuts: every key combo in 1 place (US-164)', () => {
  it('lists the 5 shortcuts with their combos, each pointing at its own section', () => {
    const list = shortcutsOf(base, allGood)
    expect(list.map((s) => [s.kind, s.label, s.binding, s.home.anchor, s.home.name])).toEqual([
      ['dictation', 'Dictation', DEFAULT_SETTINGS.hotkey.binding, 'row-hotkey', 'Dictation'],
      ['pasteLast', 'Paste last dictation', 'Ctrl+F12', 'row-paste-last-dictation', 'Dictation'],
      ['note', 'Note', 'Ctrl+Alt+N', 'row-note-chord', 'Notes'],
      ['transform', 'Transform', '', 'row-transform-chord', 'Transform'],
      ['fix', 'Fix a word', '', 'row-fix-word-chord', 'Dictionary']
    ])
    expect(list.every((s) => !s.disarmed)).toBe(true)
    // The rows it points at exist where it says.
    const app = read('App.tsx')
    expect(app).toContain('anchor="row-hotkey"')
    expect(app).toContain('label="Paste last dictation"')
    expect(read('NotesPanel.tsx')).toContain('anchor="row-note-chord"')
    expect(read('TransformPanel.tsx')).toContain('anchor="row-transform-chord"')
    expect(read('LearnPanel.tsx')).toContain('anchor="row-fix-word-chord"')
  })

  it('says when a saved shortcut is not listening, and never for one that is not set', () => {
    const list = shortcutsOf(base, { ...allGood, noteBindingValid: false, transformBindingValid: false })
    expect(list.find((s) => s.kind === 'note')?.disarmed).toBe(true)
    expect(list.find((s) => s.kind === 'transform')?.disarmed).toBe(false)
    const html = draw(base, { ...allGood, noteBindingValid: false })
    expect(html.match(/Not listening: it clashes with another shortcut here/g)).toHaveLength(1)
  })

  it('draws both groups, the combos on capture buttons, and Clear only where there is something to clear', () => {
    const html = draw(base)
    expect(html).toContain('id="sec-shortcuts"')
    expect([...html.matchAll(/class="group-title"[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['yours to set', 'built in'])
    expect([...html.matchAll(/class="row" id="(row-shortcut-[a-zA-Z-]+)"( data-mirror="")?/g)].map((m) => [m[1], Boolean(m[2])])).toEqual([
      ['row-shortcut-dictation', true],
      ['row-shortcut-paste-last', true],
      ['row-shortcut-note', true],
      ['row-shortcut-transform', true],
      ['row-shortcut-fix-word', true],
      ['row-shortcut-hands-free', false],
      ['row-shortcut-cancel', false],
      ['row-shortcut-zoom', false]
    ])
    expect(html).toContain('aria-label="Note shortcut, Ctrl+Alt+N. Click to change."')
    expect(html).toContain('aria-label="Transform shortcut, not set. Click to change."')
    expect(html.match(/>Clear</g)).toHaveLength(2)
    expect(html).not.toContain('>Reset<')
    expect(html.match(/also under/g)).toHaveLength(5)
    expect(html).toContain('aria-label="Fix a word shortcut, not set. Click to change."')
    expect(html).toContain('aria-label="Fix a word, under Dictionary"')
    expect(html).toContain('aria-label="Paste last dictation, under Dictation"')
    expect(html).toContain('Tap the dictation or note shortcut twice')
    const moved = draw({ ...base, hotkey: { ...base.hotkey, binding: 'Ctrl+Shift+D' } })
    expect(moved).toContain('aria-label="Reset the dictation shortcut"')
  })

  it('shows hands-free as on or off, with where to turn it on', () => {
    expect(draw(base)).toContain('<span class="mono-dim">double-tap</span>')
    const off = draw({ ...base, hotkey: { ...base.hotkey, doubleTap: false } })
    expect(off).toContain('<span class="mono-dim">off</span>')
    expect(off).toContain('Turn on Double-tap for hands-free under Dictation')
    expect(draw({ ...base, hotkey: { ...base.hotkey, mode: 'toggle' } })).toContain('<span class="mono-dim">off</span>')
  })

  it('explains each reason a combo is turned down', () => {
    expect(captureProblem('needs-modifier')).toContain('single letters would fire while typing')
    expect(captureProblem('needs-key')).toContain('needs a regular key too')
    expect(captureProblem('collides')).toContain('already another shortcut here')
    expect(captureProblem(undefined)).toContain('not captured')
  })

  it('clears a shortcut, and resets dictation instead of leaving murmur without one', () => {
    expect(clearedShortcut('dictation')).toEqual({ hotkey: { binding: DEFAULT_SETTINGS.hotkey.binding } })
    expect(clearedShortcut('pasteLast')).toEqual({ hotkey: { pasteLastBinding: '' } })
    expect(clearedShortcut('note')).toEqual({ notes: { binding: '' } })
    expect(clearedShortcut('transform')).toEqual({ transform: { binding: '' } })
  })

  it('sits in the rail after Dictation, inside its own guard, and search lists each shortcut once', () => {
    const app = read('App.tsx')
    expect(app).toMatch(/id: 'dictation'[^\n]+\n\s+\{ id: 'shortcuts', title: 'Shortcuts', group: 'essentials' \},\n\s+\{ id: 'dictionary'/)
    expect(app).toMatch(/<SectionGuard id="shortcuts" title="Shortcuts">\s*<ShortcutsSection[^>]+\/>\s*<\/SectionGuard>\s*<Section id="dictionary"/)
    expect(read('SettingsRail.tsx')).toContain(".row[id]:not([data-mirror])")
  })

  it('names no one and keeps murmur lowercase', () => {
    const html = draw(base)
    expect(html).not.toMatch(/La[B]roi|Wal[t]on|\bLB\b|Murmur/)
  })
})

describe('a shortcut text boxes also answer (US-189)', () => {
  const swap: ChordWarning = {
    does: 'also swaps the characters beside the cursor in a text box',
    types: false,
    safer: ['Ctrl+Alt+Shift+T']
  }
  const forward: ChordWarning = {
    does: 'also moves the cursor forward a character in a text box',
    types: false,
    safer: ['Ctrl+Alt+Shift+W']
  }
  const textKeys = { ...allGood, transformTextKey: swap, fixTextKey: forward } as HotkeysStatus
  const set: Settings = {
    ...base,
    transform: { ...base.transform, binding: 'Ctrl+T' },
    learn: { ...base.learn, fixBinding: 'Ctrl+F' }
  }

  it('says what the key does, suggests a safer chord, and leaves it the person\'s to keep', () => {
    expect(textKeyWarning('Ctrl+F', forward)).toBe(
      'Ctrl+F also moves the cursor forward a character in a text box. murmur cannot hold the key back, so that happens too and can drop your selection before murmur reads it. Ctrl+Alt+Shift+W is safer; you can keep it if it works for you.'
    )
    // A key that types lands on the selection itself.
    expect(textKeyWarning('Alt+W', { does: 'types a special character in a text box', types: true, safer: ['Ctrl+Alt+Shift+W'] })).toBe(
      'Alt+W types a special character in a text box. murmur cannot hold the key back, so it can type over the text you selected. Ctrl+Alt+Shift+W is safer; you can keep it if it works for you.'
    )
    const windows = textKeyWarning('Ctrl+K', { does: 'also adds a link in Word and searches in Chrome', types: false, safer: ['Ctrl+Alt+Shift+F8'] })!
    expect(windows).toContain('Ctrl+K also adds a link in Word and searches in Chrome. murmur')
    expect(windows).toContain('Ctrl+Alt+Shift+F8 is safer;')
    expect(textKeyWarning('', forward)).toBeNull()
    expect(textKeyWarning('Ctrl+Alt+Shift+W', null)).toBeNull()
    // Never a chord another shortcut already has: it would be turned down.
    expect(textKeyWarning('Ctrl+F', forward, ['ctrl+alt+shift+w'])).toContain('A modifier plus an F-key is safer;')
    expect(textKeyWarning('Ctrl+F', { ...forward, safer: [] })).toContain('A modifier plus an F-key is safer;')
    for (const does of KNOWN_CHORD_PHRASES) {
      for (const types of [false, true]) {
        const said = textKeyWarning('Ctrl+X', { does, types, safer: ['Ctrl+Alt+Shift+W'] })!
        expect(said).not.toMatch(/[\u2014\u2013]| - |--/)
        expect(said).not.toMatch(/\b(one|two|three)\b/i)
        expect(said).not.toMatch(/Murmur|MURMUR|versus/)
      }
    }
  })

  it('shows on both rows under Shortcuts for a saved chord, and on no other row', () => {
    const list = shortcutsOf(set, textKeys)
    expect(list.filter((s) => s.warn !== null).map((s) => s.kind)).toEqual(['transform', 'fix'])
    // The warning never disarms: the chord still says what it does.
    expect(list.every((s) => !s.disarmed)).toBe(true)
    const html = draw(set, textKeys)
    expect(html.match(/class="row-warn"/g)).toHaveLength(2)
    expect(html).toContain('aria-describedby="row-shortcut-transform-warn"')
    expect(html).toContain('id="row-shortcut-fix-word-warn"')
    // With Fix a word on the chord Transform would suggest, it suggests another kind.
    const taken = shortcutsOf({ ...set, learn: { ...set.learn, fixBinding: 'Ctrl+Alt+Shift+T' } }, textKeys)
    expect(taken.find((s) => s.kind === 'transform')?.warn).toContain('A modifier plus an F-key is safer;')
    expect(html).toMatch(/id="row-shortcut-transform"[\s\S]*?Ctrl\+T also swaps the characters beside the cursor in a text box[\s\S]*?id="row-shortcut-fix-word"/)
    expect(html).toMatch(/id="row-shortcut-fix-word"[\s\S]*?Ctrl\+F also moves the cursor forward a character in a text box/)
    // Safe chords, or chords not set, say nothing.
    expect(draw(set, allGood)).not.toContain('row-warn')
    expect(draw(base, textKeys)).not.toContain('row-warn')
  })

  it('shows on the Transform card under the chord, a saved Ctrl+T included', () => {
    const card = (hotkeys: HotkeysStatus | null): string =>
      renderToStaticMarkup(
        <TransformPanel
          settings={set}
          catalog={null}
          hotkeys={hotkeys}
          onUpdate={async () => undefined}
          onRefresh={async () => undefined}
          onKeysChanged={() => undefined}
        />
      )
    const html = card(textKeys)
    const row = html.slice(html.indexOf('id="row-transform-chord"'), html.indexOf('id="row-transform-keep"'))
    expect(row).toContain('<div class="row-warn" id="row-transform-chord-warn">Ctrl+T also swaps the characters beside the cursor in a text box')
    expect(row).toContain('aria-describedby="row-transform-chord-warn"')
    expect(html.match(/class="row-warn"/g)).toHaveLength(1)
    expect(card(allGood)).not.toContain('row-warn')
    expect(card(null)).not.toContain('row-warn')
  })
})
