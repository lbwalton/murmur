// SPDX-License-Identifier: GPL-3.0-only
// How long a chord's action waits for the chord's modifiers to come up
// before it presses copy or paste for the person (US-203). A copy or
// paste sent while they are down arrives as another shortcut
// (Cmd+Option+Shift+C is not copy). Kept apart from the hook itself so
// the callers' tests, which stand the hook in, still read the real value.

/** People hold a chord of 3 modifiers well past a second while they
 *  watch for something to happen (LB, 2026-12-04); past this, the keys
 *  are not coming up and the pill says to let go. */
export const KEYS_UP_WAIT_MS = 5_000

/** What the pill says when they never did: nothing was copied or pasted. */
export const KEYS_HELD_HINT = 'let go of the keys, then try again'

/** How a chord's wait for its own modifiers ended (US-203, US-204):
 *  they came up, they were still down after KEYS_UP_WAIT_MS, or they
 *  came up because the hook had missed their release before the press,
 *  which makes the press typing, not the chord. */
export type KeysUp = 'released' | 'held' | 'missed'
