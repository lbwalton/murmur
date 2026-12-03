// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Rgba, contrast, over, parseColor, stack } from './contrast'
import { type GlassLevel, GLASS_LEVELS, THEMES } from './themes'
import { CLEAR_BACKGROUND, SOLID_BACKGROUND, THEME_SOURCE, asLook, asLookState, pageBackground, startsWithoutMaterial, systemLook, windowLook, windowOptions, windowsBuild } from './look'

const src = (path: string): string => readFileSync(join(__dirname, '..', path), 'utf8')

describe('which look the window gets (US-150)', () => {
  const mac = { platform: 'darwin', systemVersion: '26.1.0', reducedTransparency: false }
  const win11 = { platform: 'win32', systemVersion: '10.0.22631', reducedTransparency: false }

  it('is glass on a Mac', () => {
    expect(windowLook(mac)).toBe('glass')
  })

  it('is glass on Windows 11 22H2 and up, and solid on older Windows (US-190)', () => {
    expect(windowLook(win11)).toBe('glass')
    expect(windowLook({ ...win11, windowsGlass: true })).toBe('glass')
    expect(windowLook({ ...win11, systemVersion: '10.0.22621' })).toBe('glass')
    expect(windowLook({ ...win11, systemVersion: '10.0.26100' })).toBe('glass')
    expect(windowLook({ ...win11, systemVersion: '10.0.19045' })).toBe('solid')
    expect(windowLook({ ...win11, systemVersion: '10.0.22000' })).toBe('solid')
    expect(windowLook({ ...win11, systemVersion: 'unknown' })).toBe('solid')
  })

  it('is solid on Windows when its glass is switched off for support (MURMUR_WINDOWS_GLASS=0)', () => {
    expect(windowLook({ ...win11, windowsGlass: false })).toBe('solid')
    expect(windowLook({ ...win11, systemVersion: '10.0.26100', windowsGlass: false })).toBe('solid')
    const main = src('main/index.ts')
    expect(main).toContain("windowsGlass: process.env.MURMUR_WINDOWS_GLASS !== '0'")
    // A report says why a Windows window is solid, in Windows' own words.
    expect(main).toContain("'Transparency effects is off'")
    expect(main).toContain("'glass needs Windows 11, version 22H2 or newer'")
    expect(main).toContain("'Windows glass is switched off by MURMUR_WINDOWS_GLASS=0'")
    // The build is checked first: on Windows 10 no switch brings glass.
    expect(main).toMatch(/if \(process\.platform === 'win32'\) \{\s*if \(windowsBuild\(process\.getSystemVersion\(\)\) < WIN_MATERIAL_BUILD\)/)
    expect(main).not.toContain('glass is off on Windows for now')
  })

  it('is solid anywhere else', () => {
    expect(windowLook({ ...mac, platform: 'linux' })).toBe('solid')
    expect(windowLook({ ...mac, platform: 'linux', windowsGlass: true })).toBe('solid')
  })

  it('is solid whenever the system asks for less transparency', () => {
    expect(windowLook({ ...mac, reducedTransparency: true })).toBe('solid')
    expect(windowLook({ ...win11, reducedTransparency: true })).toBe('solid')
  })

  it('is solid wherever Solid is picked under Behind the cards, and the system look ignores the pick (US-191)', () => {
    for (const facts of [mac, win11, { ...mac, reducedTransparency: true }, { ...mac, platform: 'linux' }]) {
      expect(windowLook({ ...facts, solidPicked: true })).toBe('solid')
      expect(systemLook({ ...facts, solidPicked: true })).toBe(windowLook(facts))
    }
    expect(windowLook({ ...mac, solidPicked: false })).toBe('glass')
    expect(systemLook(win11)).toBe('glass')
    expect(systemLook({ ...win11, systemVersion: '10.0.19045' })).toBe('solid')
  })

  it('trusts only a whole look state from a message (US-191)', () => {
    expect(asLookState({ look: 'solid', system: 'glass', reason: null })).toEqual({ look: 'solid', system: 'glass', reason: null })
    expect(asLookState({ look: 'solid', system: 'solid', reason: 'Reduce transparency is on' })?.reason).toBe('Reduce transparency is on')
    expect(asLookState({ look: 'solid', system: 'solid', reason: 'x'.repeat(201) })?.reason).toBeNull()
    expect(asLookState({ look: 'solid' })).toBeNull()
    expect(asLookState('solid')).toBeNull()
    expect(asLookState(null)).toBeNull()
  })

  it('follows Solid picked live in main, and tells the page the system look and why (US-191)', () => {
    const main = src('main/index.ts')
    expect(main).toContain("solidPicked: solidPicked()")
    expect(main).toContain("return getSettings().cosmetics.ground === 'solid'")
    // A change of ground follows at once; other settings changes do not.
    expect(main).toMatch(/if \(s\.cosmetics\.ground === pickedGround\) return\s*pickedGround = s\.cosmetics\.ground\s*followLook\('pick'\)/)
    // With the look unchanged, a system change still reaches the page, so
    // Desktop greys out or comes back live.
    expect(main).toContain('else if (currentSystemLook() !== toldSystem) tellLook(settingsWindow)')
    expect(main).toContain("ipc.handle('look:get', () => lookState())")
    expect(main).toContain("win.webContents.send('look:changed', state)")
    // A report names the pick, with the system's reason first when both hold.
    expect(main).toContain("return system ? `${system}, and Solid is picked` : 'Solid is picked'")
    // The address carries the system look and the pick for the first paint.
    expect(main).toContain('system: currentSystemLook(),')
    expect(main).toContain("solid: cosmetics.ground === 'solid' ? '1' : '0',")
  })

  it('has 1 writer of the look on the page after the first paint, in the same pass as the painting (US-191)', () => {
    const app = src('renderer/settings/App.tsx')
    const first = src('renderer/settings/main.tsx')
    expect(first).not.toContain('onLookChanged')
    expect(first).not.toContain('getLook')
    expect(app).toMatch(/if \(worn\) wearTheme\(worn, paperWear\)\s*if \(windowLook\) document\.documentElement\.dataset\.look = windowLook/)
    expect(app).toContain("const windowLook: WindowLook | null = solidPicked ? 'solid' : look.look")
    // The row is groundRow's (groundRow.test holds its behavior), and a
    // click on the choice already shown saves nothing.
    expect(app).toContain("const row = groundRow(Boolean(wornTheme.scene), settings.cosmetics.ground, look.system ?? 'glass')")
    expect(app).toMatch(/const ground = groundToSave\(clicked, row\)\s*if \(ground\) void update/)
    // Search finds the row by these words.
    const keywords = app.match(/anchor="row-ground"\s*keywords="([^"]*)"/)?.[1].split(' ') ?? []
    for (const word of ['solid', 'plain', 'background', 'gradient', 'transparency']) expect(keywords, word).toContain(word)
  })

  it('reads the Windows build number', () => {
    expect(windowsBuild('10.0.22631')).toBe(22631)
    expect(windowsBuild('26.1.0')).toBe(0)
    expect(windowsBuild('')).toBe(0)
  })

  it('uses the floating-panel material on a Mac and acrylic on Windows, over a clear background', () => {
    expect(windowOptions('glass', 'darwin')).toEqual({ backgroundColor: CLEAR_BACKGROUND, vibrancy: 'hud', visualEffectState: 'active' })
    expect(windowOptions('glass', 'win32')).toEqual({ backgroundColor: CLEAR_BACKGROUND, backgroundMaterial: 'acrylic' })
  })

  it('makes a solid Mac window with the material too, then takes it off, so glass later stays active', () => {
    // visualEffectState can only be set as the window is made.
    expect(windowOptions('solid', 'darwin')).toEqual({ backgroundColor: SOLID_BACKGROUND, vibrancy: 'hud', visualEffectState: 'active' })
    expect(startsWithoutMaterial('solid', 'darwin')).toBe(true)
    expect(startsWithoutMaterial('glass', 'darwin')).toBe(false)
    expect(startsWithoutMaterial('solid', 'win32')).toBe(false)
  })

  it('is solid ink otherwise, with no material', () => {
    expect(windowOptions('solid', 'win32')).toEqual({ backgroundColor: SOLID_BACKGROUND })
    expect(windowOptions('solid', 'linux')).toEqual({ backgroundColor: SOLID_BACKGROUND })
    expect(windowOptions('glass', 'linux')).toEqual({ backgroundColor: SOLID_BACKGROUND })
  })

  it('paints nothing behind a glass page and ink behind a solid one', () => {
    expect(pageBackground('glass', 'darwin')).toBe(CLEAR_BACKGROUND)
    expect(pageBackground('glass', 'win32')).toBe(CLEAR_BACKGROUND)
    expect(pageBackground('glass', 'linux')).toBe(SOLID_BACKGROUND)
    for (const platform of ['darwin', 'win32', 'linux']) expect(pageBackground('solid', platform)).toBe(SOLID_BACKGROUND)
  })

  it('is always dark to the system, so a Mac in its light look never hands it the light material', () => {
    expect(THEME_SOURCE).toBe('dark')
    expect(src('main/index.ts')).toContain('nativeTheme.themeSource = THEME_SOURCE')
  })

  it('trusts only the 2 real looks from an address or an environment variable', () => {
    expect(asLook('glass')).toBe('glass')
    expect(asLook('solid')).toBe('solid')
    for (const bad of ['', 'Glass', 'flat', null, undefined, 1, {}]) expect(asLook(bad)).toBeNull()
  })
})

describe('reading colors', () => {
  it('reads hex, rgb and rgba, and refuses the rest', () => {
    expect(parseColor('#0f0e11')).toEqual({ r: 15, g: 14, b: 17, a: 1 })
    expect(parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 })
    expect(parseColor('rgba(217, 164, 65, 0.06)')).toEqual({ r: 217, g: 164, b: 65, a: 0.06 })
    expect(parseColor('rgb(1, 2, 3)')).toEqual({ r: 1, g: 2, b: 3, a: 1 })
    expect(() => parseColor('var(--ink)')).toThrow()
    expect(() => parseColor('gold')).toThrow()
  })

  it('computes the usual contrast ratios', () => {
    const white = parseColor('#ffffff')
    const black = parseColor('#000000')
    expect(contrast(white, black)).toBeCloseTo(21, 5)
    expect(contrast(black, white)).toBeCloseTo(21, 5)
    expect(contrast(parseColor('#767676'), white)).toBeCloseTo(4.54, 2)
    // See-through text is laid over its ground first.
    expect(contrast(parseColor('rgba(0, 0, 0, 0.5)'), white)).toBeCloseTo(contrast(parseColor('#808080'), white), 1)
    expect(over(parseColor('rgba(0, 0, 0, 0.5)'), white).r).toBeCloseTo(127.5, 5)
  })
})

/** tokens.css as name to color: the :root block, with a theme's own
 *  block and a glass level's block laid over it when named (US-151),
 *  and a paper theme's wear step over those (US-186).
 *  Values written as a var() or as a color cut from another token
 *  (rgb(from var(--ink) r g b / 0.5), the panes) are resolved the way
 *  the browser does. */
function tokens(theme?: string, level: GlassLevel = 'clear', wear = 0): Record<string, Rgba> {
  const css = src('renderer/tokens.css')
  const block = (start: string): string => {
    const from = css.indexOf(start)
    if (from < 0) throw new Error(`no ${start} in tokens.css`)
    const open = css.indexOf('{', from)
    return css.slice(open, css.indexOf('\n}\n', open))
  }
  const parts = [block(':root {')]
  if (theme && theme !== 'ember') parts.push(block(`:root[data-theme='${theme}']`))
  if (level !== 'clear') parts.push(block(`:root[data-glass='${level}']`))
  if (theme && wear > 0) parts.push(block(`:root[data-theme='${theme}']:where([data-wear='${wear}'])`))
  const raw: Record<string, string> = {}
  for (const part of parts) {
    for (const [, name, value] of part.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) raw[name] = value.trim()
  }
  const resolve = (name: string, depth = 0): Rgba | undefined => {
    const value = raw[name]
    if (value === undefined || depth > 8) return undefined
    const ref = /^var\(--([a-z0-9-]+)\)$/.exec(value)
    if (ref) return resolve(ref[1], depth + 1)
    const cut = /^rgb\(from var\(--([a-z0-9-]+)\) r g b \/ (?:var\(--([a-z0-9-]+)\)|([0-9.]+))\)$/.exec(value)
    if (cut) {
      const base = resolve(cut[1], depth + 1)
      const alpha = Number(cut[2] ? raw[cut[2]] : cut[3])
      return base && Number.isFinite(alpha) ? { ...base, a: alpha } : undefined
    }
    return /^(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))$/.test(value) ? parseColor(value) : undefined
  }
  const found: Record<string, Rgba> = {}
  for (const name of Object.keys(raw)) {
    const color = resolve(name)
    if (color) found[name] = color
  }
  return found
}

/** The wear steps tokens.css gives a theme (US-186): rice paper's 1 to
 *  4, none for the rest (scenes.test.ts holds which). */
function wearSteps(theme: string): number[] {
  const css = src('renderer/tokens.css')
  const at = new RegExp(`:root\\[data-theme='${theme}'\\]:where\\(\\[data-wear='(\\d+)'\\]\\)`, 'g')
  return [...css.matchAll(at)].map((m) => Number(m[1]))
}

const FLOOR = 4.5
const black = parseColor('#000000')
/** What the Mac's dark floating-panel material (hud) shows of a white
 *  page behind the window: measured from a screenshot of the real
 *  window over a white browser page on macOS 26.6.2, 2026-11-12 (the
 *  window read 100, 101, 103 under the 50% sheet). The brightest ground
 *  the glass can have. */
const MATERIAL_OVER_WHITE = parseColor('#b9bcbd')
/** What Windows 11's acrylic shows of a white page behind the window,
 *  with the window in front (US-201), with a margin above it. A
 *  screenshot cannot catch this (taking one puts another window in
 *  front), so it was measured from LB's screen recording on Windows 11
 *  Pro 24H2, 2026-12-03, in Moonlit at Clear with Behind the cards on
 *  Desktop: the bare window read 58, 63, 70 over a white page and 25,
 *  31, 38 over a black desktop. Under the 66% sheet it wore then
 *  (#0b111f) that is about 149, 152, 146 of the white page coming
 *  through; this holds it at 160. Darker than the Mac's material, so
 *  Windows wears the Mac's sheet. */
const ACRYLIC_OVER_WHITE = parseColor('#a0a0a0')
/** What Windows 11 shows under the sheet when the window is not in front:
 *  a flat fill in place of the acrylic (US-190). Measured from 2
 *  screenshots on Windows 11 Pro 24H2, 2026-11-30, in Moonlit at Clear
 *  with Behind the cards on Desktop: the bare window read 48, 51, 58,
 *  flat, in both, with the desktop around it black. Under Moonlit's 50%
 *  sheet (#0b111f) that is 85, 85, 85. The recording of 2026-12-03 agrees:
 *  with the Start menu in front, the bare window read 37, 42, 49 over
 *  white and black alike, where this fill under the 66% sheet gives 36,
 *  40, 49. */
const WINDOWS_FLAT_FILL = parseColor('#555555')

/** Every surface of the look over a ground, and the text that sits on
 *  each, as styles.css lays them. */
function pairs(t: Record<string, Rgba>, windowGround: Rgba, look: 'glass' | 'solid' = 'glass'): Array<[string, Rgba, Rgba]> {
  // 1 glass: the top bar, the sidebar and every card are the same pane
  // (--panel, which the solid look sets to its own 85%).
  const card = stack(windowGround, look === 'solid' ? t['glass-card-solid'] : t['glass-card'])
  const well = stack(card, t['glass-well'])
  const strongFrom = stack(card, t['tint-strong-from'])
  const strongTo = stack(card, t['tint-strong-to'])
  const threadFrom = stack(card, t['tint-thread-from'])
  const threadTo = stack(card, t['tint-thread-to'])
  // Under a look, red is the glass red (styles.css sets --red to it).
  const red = t['red-glass']
  return [
    ['bright text on the window', t.text, windowGround],
    ['helper text on the window', t['text-dim-window'], windowGround],
    ['a sidebar name', t.text, card],
    ['a gold sidebar label', t.brand, card],
    ['a count in the sidebar', t['text-dim-surface'], card],
    ['the sidebar line you are on, its strong corner', t.text, strongFrom],
    ['the sidebar line you are on, its faint corner', t.text, strongTo],
    ['a tab in the top bar', t.text, card],
    ['the tab you are on', t.brand, card],
    ['the red mark in the top bar', red, card],
    ['bright text on a card', t.text, card],
    ['grey text on a card', t['text-dim-surface'], card],
    ['a gold label on a card', t.brand, card],
    ['red text on a card', red, card],
    ['green text on a card', t.ok, card],
    ['bright text in a well', t.text, well],
    ['grey text in a well', t['text-dim-surface'], well],
    ['red text in a well', red, well],
    ['text on time back, its strong corner', t.text, strongFrom],
    ['text on time back, its faint corner', t.text, strongTo],
    // The title sits in the strong corner, on its ink tag (US-173).
    ['the title of a gold card, on its ink tag', t['tag-text'], stack(strongFrom, t['tag-ink'])],
    ['the gold header of the day you are on, its strong end', t.text, threadFrom],
    ['the gold header of the day you are on, its faint end', t.text, threadTo],
    ['the to fix badge, on its solid chip', red, stack(t.ink, t['red-wash'])],
    ['the all set badge, on its solid chip', t.ok, t.ink],
    // A hotkey field while it listens for keys (US-174).
    ['the amber words of a hotkey field while it listens', t.amber, t['field-live']]
  ]
}

describe('text stays readable on the look, computed from the tokens (US-150)', () => {
  const t = tokens()

  it('finds the tokens it needs', () => {
    for (const name of ['ink', 'pane', 'text', 'brand', 'ok', 'red-glass', 'red-wash', 'text-dim-window', 'text-dim-surface', 'glass-window', 'glass-card', 'glass-card-solid', 'glass-well', 'tint-strong-from', 'tint-strong-to', 'tint-thread-from', 'tint-thread-to', 'tag-ink', 'tag-edge', 'tag-text', 'glow-top', 'glow-mid']) {
      expect(t[name], name).toBeDefined()
    }
  })

  // The glow is strongest at the very top of the window, so that is the
  // ground every solid pair is held to. Every theme in shared/themes.json
  // at every glass level (US-151).
  // A solid theme (rice paper, US-174) is its painting all the way
  // through: no desktop or glow ever shows, and it is always worn at Clear
  // (themes.ts wornLook), so only its painting is held, at Clear. Paper
  // that wears through the day (US-186) is held at every step.
  const looks = THEMES.flatMap((theme) =>
    [0, ...wearSteps(theme.id)].map(
      (wear) => [wear ? `${theme.name}, worn to step ${wear}` : theme.name, theme.id, theme.scene, theme.solid === true, wear] as const
    )
  )
  describe.each(looks)('in %s', (_name, id, scene, solid, wear) => {
    const rgb = (c: Rgba): number[] => [c.r, c.g, c.b]

    it('has its own panes, cut from its own ground', () => {
      const th = tokens(id, 'clear', wear)
      expect(rgb(th.pane)).toEqual(rgb(th.panel))
      expect(rgb(th['glass-window'])).toEqual(rgb(th.ink))
      expect(rgb(th['glass-card'])).toEqual(rgb(th.pane))
      expect(rgb(th['glass-card-solid'])).toEqual(rgb(th.pane))
      expect(rgb(th['ink-clear'])).toEqual(rgb(th.ink))
      // A gold card's title tag is the theme's ink; on paper it is the
      // ink of the words, since the paper ground is light.
      expect(rgb(th['tag-ink'])).toEqual(rgb(solid ? th.text : th.ink))
      // Helper text on the window is the theme's own cream.
      expect(th['text-dim-window']).toEqual(th.text)
      expect(th['glass-card-solid'].a).toBe(0.85)
      if (solid) {
        // Paper cards over paper: nearly opaque, a hint of the grain.
        expect(th['glass-card'].a).toBeGreaterThanOrEqual(0.85)
        return
      }
      // Clear (LB's pick, 2026-11-12): half sheet, cards at 62%.
      expect(th['glass-window'].a).toBe(0.5)
      expect(th['glass-card'].a).toBe(0.62)
    })

    it.skipIf(solid)('thickens at Soft and lets a card show more at Clearest, never thinning the sheet', () => {
      expect(tokens(id, 'soft')['glass-window'].a).toBe(0.58)
      expect(tokens(id, 'soft')['glass-card'].a).toBe(0.74)
      expect(tokens(id, 'clearest')['glass-window'].a).toBe(0.5)
      expect(tokens(id, 'clearest')['glass-card'].a).toBe(0.55)
    })

    describe.each(solid ? (['clear'] as const) : GLASS_LEVELS)('at %s glass', (level) => {
      const th = tokens(id, level, wear)

      if (!solid) {
        it.each(pairs(th, stack(MATERIAL_OVER_WHITE, th['glass-window'])))('glass over a white page: %s keeps 4.5 to 1', (_pair, text, ground) => {
          expect(contrast(text, ground)).toBeGreaterThanOrEqual(FLOOR)
        })

        it.each(pairs(th, stack(black, th['glass-window'])))('glass over a black desktop: %s keeps 4.5 to 1', (_pair, text, ground) => {
          expect(contrast(text, ground)).toBeGreaterThanOrEqual(FLOOR)
        })

        // Windows wears the Mac's sheet (US-201): held over what its
        // acrylic shows of a white page, and over its flat fill.
        it.each(pairs(th, stack(ACRYLIC_OVER_WHITE, th['glass-window'])))('glass on Windows over a white page: %s keeps 4.5 to 1', (_pair, text, ground) => {
          expect(contrast(text, ground)).toBeGreaterThanOrEqual(FLOOR)
        })

        it.each(pairs(th, stack(WINDOWS_FLAT_FILL, th['glass-window'])))('glass on Windows, not in front: %s keeps 4.5 to 1', (_pair, text, ground) => {
          expect(contrast(text, ground)).toBeGreaterThanOrEqual(FLOOR)
        })

        it.each(pairs(th, stack(th.ink, th['glow-top']), 'solid'))('solid with the glow at its brightest: %s keeps 4.5 to 1', (_pair, text, ground) => {
          expect(contrast(text, ground)).toBeGreaterThanOrEqual(FLOOR)
        })
      }

      // A painting behind the cards: every text is held over the
      // painting's most extreme color under the theme's sheet: its
      // brightest for a dark painting; for a light one its darkest, and
      // the lightest paper there could be (white).
      if (scene) {
        const grounds: Array<[string, Rgba]> = th['scene-dark']
          ? [
              ['at its darkest', stack(th['scene-dark'], th['scene-sheet'])],
              ['at its lightest', stack(parseColor('#ffffff'), th['scene-sheet'])]
            ]
          : [['at its brightest', stack(th['scene-bright'], th['scene-sheet'])]]
        for (const [where, ground] of grounds) {
          it.each(pairs(th, ground))(`glass over its painting ${where}: %s keeps 4.5 to 1`, (_pair, text, under) => {
            expect(contrast(text, under)).toBeGreaterThanOrEqual(FLOOR)
          })
          it.each(pairs(th, ground, 'solid'))(`solid over its painting ${where}: %s keeps 4.5 to 1`, (_pair, text, under) => {
            expect(contrast(text, under)).toBeGreaterThanOrEqual(FLOOR)
          })
        }
      }
    })
  })

  it('knows why the window carries no grey and no gold: over a white page neither keeps 4.5 to 1 on bare glass', () => {
    const ground = stack(MATERIAL_OVER_WHITE, t['glass-window'])
    expect(contrast(t['text-dim'], ground)).toBeLessThan(FLOOR)
    expect(contrast(t.brand, ground)).toBeLessThan(FLOOR)
    // So gold and grey always sit on a card, where both pass.
    const card = stack(ground, t['glass-card'])
    expect(contrast(t.brand, card)).toBeGreaterThanOrEqual(FLOOR)
    expect(contrast(t['text-dim-surface'], card)).toBeGreaterThanOrEqual(FLOOR)
  })

  it('needs the glass red: the plain red falls short on a glass card over a white page', () => {
    const card = stack(MATERIAL_OVER_WHITE, t['glass-window'], t['glass-card'])
    expect(contrast(t.red, card)).toBeLessThan(FLOOR)
    expect(contrast(t['red-glass'], card)).toBeGreaterThanOrEqual(FLOOR)
  })

  it('keeps the brand gold below signal amber in every theme, so no label was brightened to pass', () => {
    const lum = (c: Rgba): number => contrast(c, black)
    for (const theme of THEMES) {
      const th = tokens(theme.id)
      expect(lum(th.brand), theme.id).toBeLessThan(lum(th.amber))
    }
  })

  it('keeps a focus ring at 3 to 1 on a card, on rice paper too (US-174), however worn (US-186)', () => {
    // Paper's card is nearly opaque, so its ring is held on the card itself.
    expect(wearSteps('rice')).toEqual([1, 2, 3, 4])
    for (const wear of [0, ...wearSteps('rice')]) {
      const th = tokens('rice', 'clear', wear)
      const card = stack(th['scene-sky-top'], th['scene-sheet'], th['glass-card'])
      expect(contrast(stack(card, th['amber-soft']), card), `step ${wear}`).toBeGreaterThanOrEqual(3)
    }
  })

  it("keeps the pill's previews in the pill's own night studio colors, which no theme sets (US-174)", () => {
    const css = src('renderer/tokens.css')
    const root = tokens()
    for (const [pill, own] of [
      ['pill-ink', 'ink'],
      ['pill-text', 'text'],
      ['pill-dim', 'text-dim'],
      ['pill-amber', 'amber'],
      ['pill-brand', 'brand'],
      ['pill-red', 'red'],
      ['pill-edge', 'panel-edge'],
      ['pill-dot', 'cream-25'],
      ['pill-glass', 'panel-glass']
    ]) {
      expect(root[pill], pill).toEqual(root[own])
      expect(css.match(new RegExp(`--${pill}:`, 'g')), pill).toHaveLength(1)
    }
    const styles = src('renderer/settings/styles.css')
    expect(styles).toMatch(/\.mini-pill,\n\.loop-tile-wrap \{\n  --ink: var\(--pill-ink\);\n  --text: var\(--pill-text\);\n  --text-dim: var\(--pill-dim\);\n  --amber: var\(--pill-amber\);/)
    for (const painter of ['overlay/SpeckleWave.tsx']) expect(src(`renderer/${painter}`)).toContain('getComputedStyle(canvas)')
    expect(src('renderer/overlay/InkWave.tsx').match(/tokenColor\('--[a-z-]+', \[[0-9, ]+\], canvas\)/g)).toHaveLength(6)
  })
})

describe('where the look is applied', () => {
  const css = src('renderer/settings/styles.css')
  const look = css.slice(css.indexOf('/* Glass over your desktop (US-150'))

  it('is all under data-look, so no look at all is the flat night studio', () => {
    expect(look.length).toBeGreaterThan(1000)
    const selectors = [...look.matchAll(/^([^\s@/}][^{]*)\{/gm)].map((m) => m[1].trim())
    expect(selectors.length).toBeGreaterThan(10)
    for (const selector of selectors) expect(selector.startsWith('html[data-look')).toBe(true)
  })

  it('wears 1 sheet on Windows and a Mac: no Windows block in the tokens and no Windows mark on the page (US-201)', () => {
    for (const file of ['renderer/tokens.css', 'renderer/settings/styles.css']) expect(src(file)).not.toMatch(/data-os/)
    expect(src('renderer/settings/main.tsx')).not.toMatch(/dataset\.os/)
  })

  it('makes helper text on the window cream and puts grey back on every surface', () => {
    // Named twice, to outrank a theme's own tokens on the same element.
    expect(look).toMatch(/html\[data-look\]\[data-look\] \{\s*--panel: var\(--glass-card\);\s*--text-dim: var\(--text-dim-window\);\s*--red: var\(--red-glass\);/)
    expect(look).toMatch(/html\[data-look='solid'\]\[data-look='solid'\] \{\s*--panel: var\(--glass-card-solid\);/)
    // The bar and the sidebar are surfaces too.
    expect(look).toMatch(/:is\(\s*\.masthead,\s*\.rail,\s*\.panel,/)
    for (const theme of THEMES.filter((t) => t.id !== 'ember')) {
      expect(src('renderer/tokens.css')).toContain(`:root[data-theme='${theme.id}'],\n[data-theme-preview='${theme.id}'] {`)
    }
    expect(look).toMatch(/\.loop-tile-wrap\s*\) \{\s*--text-dim: var\(--text-dim-surface\);/)
    expect(look).toContain("html[data-look='glass'] body::before {\n  background: var(--glass-window);")
    // A painted theme (US-151): its own night fills the window until the
    // painting's first frame lands, outranking the glass's see-through
    // body, and its ink sheet lies over the painting.
    expect(look).toContain("html[data-look][data-ground='scene'] body {\n  background: var(--scene-sky-mid);")
    expect(look).toContain("html[data-look][data-ground='scene'] body::before {\n  background: var(--scene-sheet);")
  })

  it('is 1 glass: the top bar, the sidebar and your dictations are the card pane, with no faint gold wash', () => {
    expect(look).toMatch(/html\[data-look\] \.masthead \{\s*background: var\(--panel\);/)
    expect(look).toMatch(/html\[data-look\] \.rail \{[^}]*background: var\(--panel\);/)
    expect(look).toMatch(/html\[data-look\] \.history \{[^}]*background: var\(--panel\);/)
    // Only the 2 token rules name a pane; every surface takes --panel, so
    // the solid look's 85% reaches all of them.
    expect(look.match(/var\(--glass-card(-solid)?\)/g)).toHaveLength(2)
    expect(css).not.toContain('--tint-frame')
    expect(src('renderer/tokens.css')).not.toContain('--tint-frame')
  })

  it('keeps the page out from under the bar: it scrolls in its own box', () => {
    expect(css).toMatch(/\.page-scroll \{[^}]*overflow-y: auto;/)
    expect(css).toMatch(/\.masthead \{\s*position: relative;/)
    expect(css).not.toMatch(/\.masthead \{[^}]*position: sticky/)
    const app = src('renderer/settings/App.tsx')
    expect(app.match(/className="page-scroll" tabIndex=\{-1\}/g)).toHaveLength(2)
    // The box takes the keyboard on each page, so the scroll keys work.
    expect(app).toMatch(/pageScroller\(\)\?\.scrollTo\(0, 0\)\s*markScrollbars\(\)\s*focusPageScroller\(\)/)
    // A narrow window insets the page and the bar, never the shell.
    expect(css).not.toMatch(/\.shell \{\s*padding/)
  })

  it('puts gold where it says something: time back, the sidebar line you are on, the header of the day you are on', () => {
    // 1 strong gold card per page (US-156): Home's time back, Analytics' this
    // month, Journey's belt, Settings' setup running now; none on Wrap-up.
    expect(look).toMatch(/html\[data-look\] :is\(\.home-timeback, \.panel-strong, \.running-strip\) \{[^}]*--text-dim: var\(--text\);[^}]*var\(--tint-strong-from\), var\(--tint-strong-to\)\), var\(--panel\);/)
    expect(src('renderer/settings/AnalyticsView.tsx')).toMatch(/<section className="panel panel-strong">\s*<p className="micro-label">this month<\/p>/)
    expect(src('renderer/settings/JourneyView.tsx')).toMatch(/<section className="panel panel-strong">\s*<div className="panel-head">\s*<p className="micro-label">the journey<\/p>/)
    expect(src('renderer/settings/WrapUpView.tsx')).not.toContain('panel-strong')
    // A gold card's title is brand gold on its ink tag; its links stay cream (US-173).
    expect(look).toMatch(/html\[data-look\] :is\(\.home-timeback, \.panel-strong, \.running-strip\) \.micro-label \{[^}]*width: fit-content;[^}]*color: var\(--tag-text\);[^}]*background: var\(--tag-ink\);[^}]*box-shadow: inset 0 0 0 1px var\(--tag-edge\);/)
    expect(look).toMatch(/html\[data-look\] :is\(\.home-timeback, \.panel-strong, \.running-strip\) \.micro-label \{[^}]*border-radius: 6px;/)
    expect(src('renderer/settings/HomeView.tsx')).toMatch(/<section className="panel home-timeback">\s*<p className="micro-label">back today<\/p>/)
    expect(src('renderer/settings/ProfileCards.tsx')).toContain('<p className="micro-label running-kicker">running now</p>')
    expect(look).toMatch(/html\[data-look\] :is\(\.home-timeback, \.panel-strong, \.running-strip\) \.link-btn \{\s*color: var\(--text\);/)
    expect(look).not.toMatch(/:is\(\.micro-label, \.link-btn\)/)
    // Journey's level reads like a number, not a faint box (US-177).
    expect(src('renderer/settings/JourneyView.tsx')).toMatch(/<HoverNote className="level-chip"[^>]*>\s*<b className="level-value">\{progress\.level\.toLocaleString\(\)\}<\/b>\{' '\}\s*<span className="level-word">level<\/span>/)
    expect(css).toMatch(/\.level-chip \{[^}]*padding: 0;[^}]*border: 0;[^}]*color: var\(--text\);/)
    expect(css).toMatch(/\.level-value \{[^}]*font-size: 22px;[^}]*font-weight: 650;/)
    expect(css).toMatch(/\.level-word \{[^}]*font-family: var\(--font-mono\);[^}]*text-decoration: underline dotted var\(--text-dim\);/)
    // Settings' gold card is the running now strip (ProfileCards), held by the rule above.
    expect(src('renderer/settings/ProfileCards.tsx')).toContain('<div className="running-strip" id="running-now">')
    for (const page of ['AnalyticsView', 'JourneyView', 'HomeView']) {
      expect(src(`renderer/settings/${page}.tsx`).match(/panel-strong/g)?.length ?? 0, page).toBeLessThanOrEqual(1)
    }
    expect(look).toMatch(/:is\(\.rail-item-on, \.rail-item-on:hover\) \{[^}]*color: var\(--text\);[^}]*var\(--tint-strong-from\), var\(--tint-strong-to\)\);/)
    expect(look).toMatch(/html\[data-look\] \.day-head-on::before \{[^}]*var\(--tint-thread-from\), var\(--tint-thread-to\)\);/)
    // Names are cream until picked; the tab you are on is gold.
    expect(look).toMatch(/html\[data-look\] :is\(\.nav-btn, \.rail-item\) \{\s*color: var\(--text\);/)
    expect(look).toMatch(/html\[data-look\] \.nav-btn\[aria-current='page'\] \{\s*color: var\(--brand\);/)
  })

  it('makes a well darker glass, not solid ink', () => {
    expect(look).toMatch(/html\[data-look\] :is\(\.well, \.group-rows\) \{\s*background: var\(--glass-well\);/)
  })

  it('blurs nothing under a look: none added, and the flat look\'s 2 switched off', () => {
    expect(look).not.toMatch(/backdrop-filter:\s*blur/)
    expect(look).toMatch(/html\[data-look\] :is\(\.ask-first, \.btn\.btn-test\) \{\s*-webkit-backdrop-filter: none;\s*backdrop-filter: none;/)
    // Every blur in the stylesheet belongs to one of those 2.
    const before = css.slice(0, css.indexOf('/* Glass over your desktop (US-150'))
    const blurred = [...before.matchAll(/^([^\s@/}][^{]*)\{[^}]*?\bbackdrop-filter:\s*blur/gm)].map((m) => m[1].trim())
    expect(blurred.sort()).toEqual(['.ask-first', '.btn.btn-test'])
  })

  it('leaves the edges that say something (Finish setup, the profile in use), and a waiting take is a card with a red dot', () => {
    expect(look).toContain('html[data-look] :is(.panel, .group, .running-strip, .history) {')
    expect(look).not.toMatch(/:is\([^)]*\.(finish|profile-card)[^)]*\) \{\s*border-color/)
    expect(look).toMatch(/html\[data-look\] \.health-bad \{\s*background: linear-gradient\(var\(--red-wash\), var\(--red-wash\)\), var\(--ink\);/)
    expect(css).not.toMatch(/\.waiting-strip \{[^}]*border-color/)
    expect(src('renderer/settings/HomeView.tsx')).toMatch(/waiting to retry\s*<span className="rail-dot" aria-hidden="true" \/>/)
  })

  it('is made in main from the rules, switches live, and leaves the overlay pill alone', () => {
    const main = src('main/index.ts')
    expect(main).toContain('...windowOptions(shownLook, process.platform),')
    expect(main).toContain('if (startsWithoutMaterial(shownLook, process.platform)) win.setVibrancy(null)')
    // Ink behind the page until it has drawn itself, and during a reload.
    expect(main).toMatch(/'did-finish-load', \(\) => \{\s*if \(!win\.isDestroyed\(\)\) win\.setBackgroundColor\(pageBackground\(shownLook, process\.platform\)\)/)
    expect(main).toMatch(/'did-start-loading', \(\) => \{\s*if \(!win\.isDestroyed\(\)\) win\.setBackgroundColor\(SOLID_BACKGROUND\)/)
    expect(main).toContain('reducedTransparency: nativeTheme.prefersReducedTransparency')
    // Live: the theme's event, and on a Mac the system's own notice too,
    // since the window did not follow the switch through the theme alone.
    expect(main).toMatch(/const followLook = \(heard: string\): void => \{\s*const look = currentLook\(\)/)
    expect(main).toContain("nativeTheme.on('updated', () => followLook('theme'))")
    expect(main).toContain("subscribeWorkspaceNotification('NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification'")
    const overlay = src('main/overlay/index.ts')
    expect(overlay).toContain('focusable: false')
    expect(overlay).not.toMatch(/vibrancy|backgroundMaterial|shared\/look/)
    expect(src('preload/settings.ts')).toContain("ipcRenderer.invoke('look:get')")
  })
})
