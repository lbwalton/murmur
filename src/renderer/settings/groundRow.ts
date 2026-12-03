// SPDX-License-Identifier: GPL-3.0-only
// Behind the cards (US-191): what the row offers, which choice it shows as
// picked, what a click saves, and its line. Pure, so the tests hold the
// row's behavior, not only its source.
import { type Ground, groundShown } from '../../shared/themes'

export interface GroundRow {
  options: Array<{ value: Ground; label: string; disabled?: boolean }>
  /** The choice shown as picked: display only (groundShown). */
  value: Ground
}

/** The row for a theme with or without a painting, the saved choice, and
 *  the look the system can give. Painting only where the theme has one;
 *  Desktop greyed out where the desktop cannot show through. */
export function groundRow(hasScene: boolean, saved: Ground, system: 'glass' | 'solid'): GroundRow {
  return {
    options: [
      ...(hasScene ? [{ value: 'scene' as const, label: 'Painting' }] : []),
      { value: 'desktop', label: 'Desktop', disabled: system === 'solid' },
      { value: 'solid', label: 'Solid' }
    ],
    value: groundShown(saved, hasScene, system)
  }
}

/** What a click saves: nothing for the choice already shown as picked, so
 *  a saved Painting on a theme with no painting, or a saved Desktop shown
 *  as Solid while the desktop cannot show, is never rewritten. */
export function groundToSave(clicked: Ground, row: GroundRow): Ground | null {
  return clicked === row.value ? null : clicked
}

/** Behind the cards' line: what each choice fills the window with, and,
 *  where the desktop cannot show through, why Desktop is greyed out (null
 *  when it can show). */
export function groundDesc(hasScene: boolean, greyedBecause: string | null): string {
  const choices = hasScene
    ? "The theme's painting, your desktop through the glass, or Solid: the theme's own ink with the gold glow."
    : "Your desktop through the glass, or Solid: the theme's own ink with the gold glow."
  if (greyedBecause === null) return choices
  return `${choices} Desktop is greyed out: ${greyedBecause || 'the desktop cannot show through here'}.`
}
