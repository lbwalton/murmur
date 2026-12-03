// SPDX-License-Identifier: GPL-3.0-only
// Behind the cards' line (US-191): what each choice fills the window with,
// and why Desktop is greyed out where the desktop cannot show through.
import { describe, expect, it } from 'vitest'
import { groundDesc, groundRow, groundToSave } from './groundRow'

describe('Behind the cards offers, shows and saves', () => {
  const values = (row: ReturnType<typeof groundRow>): string[] => row.options.map((o) => o.value)
  const greyed = (row: ReturnType<typeof groundRow>): string[] => row.options.filter((o) => o.disabled).map((o) => o.value)

  it('offers Painting only on a theme with a painting', () => {
    expect(values(groundRow(true, 'scene', 'glass'))).toEqual(['scene', 'desktop', 'solid'])
    expect(values(groundRow(false, 'scene', 'glass'))).toEqual(['desktop', 'solid'])
  })

  it('greys out Desktop only where the desktop cannot show through', () => {
    expect(greyed(groundRow(true, 'desktop', 'glass'))).toEqual([])
    expect(greyed(groundRow(true, 'desktop', 'solid'))).toEqual(['desktop'])
    expect(greyed(groundRow(false, 'solid', 'solid'))).toEqual(['desktop'])
  })

  it('shows a choice that is always among the options, and never a greyed one', () => {
    for (const hasScene of [true, false]) {
      for (const saved of ['scene', 'desktop', 'solid'] as const) {
        for (const system of ['glass', 'solid'] as const) {
          const row = groundRow(hasScene, saved, system)
          const shown = row.options.find((o) => o.value === row.value)
          expect(shown, `${hasScene} ${saved} ${system}`).toBeDefined()
          expect(shown?.disabled, `${hasScene} ${saved} ${system}`).toBeFalsy()
        }
      }
    }
  })

  it('saves nothing for a click on the choice already shown as picked', () => {
    // Night studio with Painting saved shows Desktop: a click on it keeps
    // Painting, so Moonlit still opens on its painting.
    expect(groundToSave('desktop', groundRow(false, 'scene', 'glass'))).toBeNull()
    // Desktop saved, shown as Solid under Reduce transparency: a click on
    // Solid keeps Desktop, so it comes back by itself.
    expect(groundToSave('solid', groundRow(true, 'desktop', 'solid'))).toBeNull()
    expect(groundToSave('solid', groundRow(true, 'scene', 'glass'))).toBe('solid')
    expect(groundToSave('scene', groundRow(true, 'desktop', 'solid'))).toBe('scene')
  })
})

describe('Behind the cards says what each choice is', () => {
  it('names the painting only on a theme that has one', () => {
    expect(groundDesc(true, null)).toBe("The theme's painting, your desktop through the glass, or Solid: the theme's own ink with the gold glow.")
    expect(groundDesc(false, null)).toBe("Your desktop through the glass, or Solid: the theme's own ink with the gold glow.")
  })

  it('says why Desktop is greyed out, in the system\'s own words', () => {
    expect(groundDesc(true, 'Reduce transparency is on')).toMatch(/ Desktop is greyed out: Reduce transparency is on\.$/)
    expect(groundDesc(false, 'Transparency effects is off')).toMatch(/ Desktop is greyed out: Transparency effects is off\.$/)
    expect(groundDesc(false, 'glass needs Windows 11, version 22H2 or newer')).toMatch(/greyed out: glass needs Windows 11, version 22H2 or newer\.$/)
    expect(groundDesc(false, '')).toMatch(/greyed out: the desktop cannot show through here\.$/)
  })

  it('follows the copy rules: no dashes between clauses, murmur never capitalized', () => {
    for (const line of [groundDesc(true, null), groundDesc(false, 'Reduce transparency is on')]) {
      expect(line).not.toMatch(/\u2014| - |--/)
      expect(line).not.toMatch(/Murmur/)
    }
  })
})
