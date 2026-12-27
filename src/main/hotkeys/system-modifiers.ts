// SPDX-License-Identifier: GPL-3.0-only
// Which modifier keys the person's hands hold right now, from the system
// rather than the hook (US-204). On the Mac, osascript reads the
// hardware's modifier flags (CGEventSourceFlagsState of the HID system
// state) in about 100 ms: no permission, no compiled code, and only the
// 4 modifier bits are kept. Other systems answer null, which changes
// nothing.
import { execFile } from 'node:child_process'
import { type ModifierState, parseModifierFlags } from './missed-release'

// kCGEventSourceStateHIDSystemState is 1: the keys themselves, so a
// keystroke murmur sends for a paste never counts.
const MAC_SCRIPT = 'ObjC.import("CoreGraphics"); $.CGEventSourceFlagsState(1)'
const TIMEOUT_MS = 1_500

export function readSystemModifiers(): Promise<ModifierState | null> {
  if (process.platform !== 'darwin') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', MAC_SCRIPT], { timeout: TIMEOUT_MS }, (error, out) => {
        resolve(error ? null : parseModifierFlags(String(out)))
      })
    } catch {
      resolve(null)
    }
  })
}
