// SPDX-License-Identifier: GPL-3.0-only
// Settings shape, defaults, and the pure merge logic. IO lives in
// src/main/settings; keeping this file pure keeps it unit-testable.
import {
  DEFAULT_IDEAS_TEMPLATE,
  DEFAULT_NOTE_ENTRY_TEMPLATE,
  DEFAULT_NOTE_PATH_TEMPLATE,
  DEFAULT_TASKS_TEMPLATE
} from './notes'
import { LOOP_LEVEL_DEFAULT, type OverlayLook, normalizeLoopLevel, normalizeOverlayLook } from './overlay-state'
import { DEFAULT_FILED_HEADING_TEMPLATE } from './sorter'
import { DEFAULT_TYPING_WPM, clampTypingWpm } from './timeback'
import { type GlassLevel, type Ground, type Motion, normalizeGlass, normalizeGround, normalizeMotion, normalizeTheme } from './themes'
import { normalizeZoom } from './zoom'

export type MicMode = 'ready' | 'press'

export const UPDATE_MODES = ['auto', 'ask', 'off'] as const
export type UpdateMode = (typeof UPDATE_MODES)[number]

/** A connection a profile carries, shaped like the cleanup slot. */
export interface ProfileConnection {
  enabled: boolean
  baseUrl: string
  llmModel: string
}

/**
 * A saved provider setup (murmur Pro). Since US-154 a profile holds the
 * whole setup: speech, cleanup, and the notes sorting and Transform
 * connections. Keys never live in a profile: the key ring serves each
 * base URL's key. A profile saved before US-154 has only the speech
 * fields and applies only those, until it is saved again.
 */
export interface ProviderProfile {
  id: string
  name: string
  baseUrl: string
  sttModel: string
  llmModel: string
  polish?: ProfileConnection
  sort?: ProfileConnection & { protocol: 'chat' | 'decide'; threshold: number }
  transform?: ProfileConnection
}

export type ProfilesView = 'row' | 'arc'

export interface Settings {
  hotkey: {
    mode: 'hold' | 'toggle'
    binding: string
    /** Chord that pastes the newest history entry. Empty means the
     *  feature is disarmed; it only works once the user captures one. */
    pasteLastBinding: string
    /** Hold to talk only: tap the hotkey twice to keep the mic open hands-free. */
    doubleTap: boolean
  }
  provider: {
    baseUrl: string
    sttModel: string
    llmModel: string
    /** The base URL that was active when the API key was saved. Not a
     *  secret: it lets every surface say honestly that the saved key
     *  belongs to a different provider after a switch. Empty means
     *  unknown (keys saved before this field existed). */
    keySavedForBaseUrl: string
    /** Saved provider setups (murmur Pro): switch endpoint, models,
     *  and the matching key in one click. The active fields above stay
     *  the single source of truth for what runs. */
    profiles: ProviderProfile[]
    /** The profile last applied or saved (US-154), so the window can
     *  say when the setup has changed since. Empty when none is. */
    activeProfile: string
    /** How Profiles shows them (US-160, US-161): the card in use and a
     *  row of names, or cards on an arc. Anything else reads as row. */
    profilesView: ProfilesView
  }
  /** Separate cleanup connection, so speech and cleanup can run on
   *  different providers (Groq speech, DeepSeek cleanup). It joins the
   *  pipeline only when enabled AND fully configured with its own key;
   *  anything less and cleanup rides the provider block above, exactly
   *  as before the slot existed. */
  polish: {
    enabled: boolean
    baseUrl: string
    llmModel: string
  }
  formatting: {
    level: 'off' | 'light' | 'full'
    numbers: 'auto' | 'words' | 'digits'
    /** Smart lists: spoken sequences and item run-ons become real lists
     *  (polish prompt plus spoken list commands). Off keeps today's
     *  behavior exactly. */
    smartLists: boolean
    /** Apply corrections (US-105): a spoken slip-up and its fix (Tuesday,
     *  oh wait, I mean Wednesday) come out as the fix alone. Off keeps
     *  today's behavior exactly. */
    corrections: boolean
  }
  insertion: {
    mode: 'paste' | 'copy'
  }
  /** The mic murmur listens to (US-110). Empty id and label follow the
   *  system default, also after a mic is unplugged or the computer
   *  wakes. A pick is kept by id and by name, so it is found again when
   *  its id changes; while it is unplugged the default stands in. */
  microphone: {
    id: string
    label: string
  }
  overlay: {
    style: string
    /** How the pill is drawn (US-061): pill, compact, or bare. */
    look: OverlayLook
    /** Where the hands-free loop rests after its fade, in percent
     *  (US-117): 10 to 100 in steps of 5; 100 never fades. */
    loopLevel: number
  }
  cosmetics: {
    accent: string
    /** The window's theme, an id in shared/themes.json (US-151). */
    uiTheme: string
    /** Behind the cards: the theme's painting, the desktop through the
     *  glass, or solid ink with the gold glow (US-191). 1 choice shared by
     *  every theme; on a theme with no painting, Painting reads as Desktop. */
    ground: Ground
    /** How much the glass lets through; murmur Pro. Clear for everyone. */
    glass: GlassLevel
    /** How fast a theme's painting moves; off stands it still. */
    motion: Motion
    /** Activity-wall fill: 'orange' (the default), 'belt' (follows
     *  rank), or any earned belt-color accent id. Unknown or locked
     *  ids fall back to orange at render time. */
    heat: string
    /** Paper mode for the wall: white squares, fills darken. Earned
     *  with the black belt; dark fills invert automatically anyway. */
    heatInverted: boolean
  }
  dictionary: Array<{ from: string; to: string }>
  /** Keeping the dictionary current (US-184, US-185). */
  learn: {
    /** Learn from my fixes: off until the person turns it on. After a
     *  take is pasted, murmur looks at the box it typed into for about
     *  a minute and counts spelling fixes; a fix seen in enough takes
     *  becomes a suggestion, never a word added on its own. macOS only
     *  for now: on Windows it is never read. */
    watch: boolean
    /** Fix a word: the chord that takes the selected word and asks how
     *  it should be written. Empty means the chord is disarmed. */
    fixBinding: string
  }
  expansions: Array<{ trigger: string; text: string }>
  sounds: {
    enabled: boolean
    volume: number
  }
  history: {
    retentionDays: number
    /** Seal the words in history.jsonl (US-138). It protects the file on
     *  disk: words still show on Home. */
    encrypt: boolean
    /** Keep dictated words out of murmur's windows and notifications
     *  while sharing a screen or filming (US-145). Stored, so a restart
     *  mid-recording reveals nothing. Copy and paste-last still work. */
    hideWords: boolean
  }
  recap: {
    enabled: boolean
    time: string
  }
  /** Time back (US-059): the typing speed every "minutes you did not
   *  spend typing" number is measured against. Clamped on load and
   *  again in the pure math, so a corrupt value can never divide by
   *  zero or invent hours. */
  timeBack: {
    typingWpm: number
    /** The 30-minute nod (US-060): a notification each time today's
     *  time back crosses a mark. On by default, a celebration like
     *  promotions and unlocks, with a switch those two lack. */
    milestones: boolean
  }
  /** Brain dump: a second chord dictates into a markdown file instead
   *  of the cursor. The folder is any folder (an Obsidian vault is one);
   *  empty keeps the whole feature dormant. Templates are relative to
   *  the folder and rendered by shared/notes.ts. */
  notes: {
    binding: string
    folder: string
    pathTemplate: string
    entryTemplate: string
    /** Sorting (US-051): after a note lands, a model labels each
     *  sentence task, idea, or note and murmur copies tasks and ideas
     *  to their files with links back. Off writes the inbox only. */
    sort: boolean
    tasksTemplate: string
    ideasTemplate: string
    /** Heading a day's filed lines gather under in the tasks and ideas
     *  files. Empty writes one flat list. */
    filedHeadingTemplate: string
    /** Ask the sort model to name each note, so {topic} in the heading
     *  says what a group is about at a glance. */
    topicHeadings: boolean
    /** The note receipt (US-082): a notification after each note that
     *  names where it landed and opens it on a click. On by default. */
    receipts: boolean
    /** Desktop reminders that read the tasks file and say what is
     *  still open. Off by default: notifications are opt in. */
    reminders: {
      enabled: boolean
      times: string[]
    }
    /** The sort connection, shaped like the cleanup slot: enabled false
     *  means same as cleanup; a complete separate slot runs on its own.
     *  protocol says what the separate slot speaks: an OpenAI-compatible
     *  chat model, or a decision model (US-057) that answers typed
     *  questions and never writes text. */
    connection: {
      enabled: boolean
      baseUrl: string
      llmModel: string
      protocol: 'chat' | 'decide'
      /** On a decision connection, a line whose label confidence falls
       *  below this stays in the inbox instead of filing (US-058).
       *  A chat model reports no confidence, so it never applies there. */
      threshold: number
    }
  }
  /** Speak an edit (US-054): a third chord turns the selection into
   *  the subject of a spoken instruction. */
  transform: {
    binding: string
    /** Keep each transform's original selection in the history file.
     *  Off holds it in memory only: paste-last still restores it until
     *  the next dictation or transform, or quit, and nothing is written
     *  to disk. */
    keepOriginals: boolean
    /** The transform connection, shaped like the cleanup slot: enabled
     *  false means same as cleanup; a complete separate slot (key served
     *  by the ring under its base URL) runs on its own. */
    connection: {
      enabled: boolean
      baseUrl: string
      llmModel: string
    }
  }
  autostart: boolean
  showDockIcon: boolean
  /** The settings window's zoom (US-111), a factor from shared/zoom.ts:
   *  Cmd or Ctrl plus and minus step it, zero resets it to 1. Only the
   *  settings window zooms; the pill stays its own size. */
  windowZoom: number
  /** Refresh the bundled provider catalog (rates, presets, nuances)
   *  from the murmur repo at launch: a read-only file fetch to the same
   *  GitHub host the updater already contacts, carrying no user data. */
  /** Whether the mic stays ready or opens on the press (US-135). */
  micMode: MicMode
  /** How updates arrive (US-136). Off also stops every update request. */
  updates: UpdateMode
  catalogRefresh: boolean
  /** Plain http hosts the person confirmed sending to (US-140). */
  trustedHttpHosts: string[]
  /** Last app version whose what's new section the user opened; the
   *  home tab shows a quiet marker while it trails the running one. */
  whatsNewSeenVersion: string
  onboarding: {
    completed: boolean
  }
  /** When murmur was installed (US-107), ms since epoch. 0 until main
   *  records it on the first launch of a build that knows it. */
  installedAt: number
  /** murmur Pro's quiet touches (US-107). */
  pro: {
    /** Paint the mark each day: the first window open of a day paints
     *  the header mark in with brush strokes and lifts it close. Off
     *  keeps the day's brushwork still. */
    dailyPaint: boolean
    /** Local day key (YYYY-MM-DD) the daily fill last played on. */
    lastPaintDay: string
    /** The once-ever Home offer is answered: See Pro, No thanks, or a
     *  purchase. It never comes back. */
    offerDone: boolean
    /** An activation happened; the next Home visit says thank you once. */
    thanksPending: boolean
  }
}

// This module loads in main AND in sandboxed renderers, where the node
// process global does not exist. Never touch process directly here.
function isMacPlatform(): boolean {
  if (typeof process !== 'undefined' && typeof process.platform === 'string') {
    return process.platform === 'darwin'
  }
  if (typeof navigator !== 'undefined') {
    return navigator.platform.toLowerCase().includes('mac')
  }
  return false
}

export const DEFAULT_SETTINGS: Settings = {
  hotkey: {
    mode: 'hold',
    binding: isMacPlatform() ? 'Alt+Space' : 'Ctrl+Space',
    pasteLastBinding: '',
    doubleTap: true
  },
  provider: {
    baseUrl: 'https://api.groq.com/openai/v1',
    keySavedForBaseUrl: '',
    sttModel: 'whisper-large-v3-turbo',
    // Groq decommissioned the llama defaults 2026-08-16; gpt-oss-120b is
    // their documented replacement (console.groq.com/docs/deprecations).
    llmModel: 'openai/gpt-oss-120b',
    profiles: [],
    activeProfile: '',
    profilesView: 'row'
  },
  polish: {
    enabled: false,
    baseUrl: '',
    llmModel: ''
  },
  formatting: {
    level: 'full',
    numbers: 'auto',
    smartLists: false,
    corrections: false
  },
  insertion: {
    mode: 'paste'
  },
  microphone: {
    id: '',
    label: ''
  },
  overlay: {
    style: 'bars',
    look: 'pill',
    loopLevel: LOOP_LEVEL_DEFAULT
  },
  cosmetics: {
    accent: 'amber',
    uiTheme: 'ember',
    ground: 'scene',
    glass: 'clear',
    motion: 'normal',
    heat: 'orange',
    heatInverted: false
  },
  dictionary: [],
  learn: {
    watch: false,
    fixBinding: ''
  },
  expansions: [],
  sounds: {
    enabled: true,
    volume: 0.5
  },
  history: {
    retentionDays: 90,
    encrypt: true,
    hideWords: false
  },
  recap: {
    enabled: false,
    time: '17:30'
  },
  timeBack: {
    typingWpm: DEFAULT_TYPING_WPM,
    milestones: true
  },
  notes: {
    binding: '',
    folder: '',
    pathTemplate: DEFAULT_NOTE_PATH_TEMPLATE,
    entryTemplate: DEFAULT_NOTE_ENTRY_TEMPLATE,
    sort: false,
    tasksTemplate: DEFAULT_TASKS_TEMPLATE,
    ideasTemplate: DEFAULT_IDEAS_TEMPLATE,
    filedHeadingTemplate: DEFAULT_FILED_HEADING_TEMPLATE,
    topicHeadings: false,
    receipts: true,
    reminders: {
      enabled: false,
      times: ['08:30', '13:00', '17:30']
    },
    connection: {
      enabled: false,
      baseUrl: '',
      llmModel: '',
      protocol: 'chat',
      threshold: 0.5
    }
  },
  transform: {
    binding: '',
    keepOriginals: true,
    connection: {
      enabled: false,
      baseUrl: '',
      llmModel: ''
    }
  },
  autostart: false,
  showDockIcon: false,
  windowZoom: 1,
  micMode: 'ready',
  updates: 'auto',
  catalogRefresh: true,
  trustedHttpHosts: [],
  whatsNewSeenVersion: '',
  onboarding: {
    completed: false
  },
  installedAt: 0,
  pro: {
    dailyPaint: true,
    lastPaintDay: '',
    offerDone: false,
    thanksPending: false
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/**
 * Deep-merge stored settings over defaults. Objects merge recursively,
 * arrays and scalars replace, and keys this build does not know about
 * are preserved so an older build never destroys a newer one's settings.
 * A stored value whose type disagrees with the default is discarded:
 * foreign or corrupt settings must never break the app.
 */
export function mergeSettings<T extends object>(defaults: T, stored: unknown): T {
  if (!isPlainObject(stored)) return structuredClone(defaults)
  const out = structuredClone(defaults) as Record<string, unknown>
  for (const [key, value] of Object.entries(stored)) {
    const base = out[key]
    if (isPlainObject(base)) {
      if (isPlainObject(value)) out[key] = mergeSettings(base, value)
      continue
    }
    if (Array.isArray(base)) {
      if (Array.isArray(value)) out[key] = structuredClone(value)
      continue
    }
    if (base !== undefined && typeof base !== typeof value) continue
    out[key] = structuredClone(value)
  }
  return sanitizeEntryLists(out) as T
}

// Entry lists must hold exactly their declared shapes: a malformed
// entry that slips into the stored file (issue 1 killed the whole
// settings window over an expansion with no text) is dropped on load
// rather than trusted. Fail open: the rest of the file survives.
function stringPair(value: unknown, a: string, b: string): boolean {
  if (!isPlainObject(value)) return false
  const v = value as Record<string, unknown>
  return typeof v[a] === 'string' && typeof v[b] === 'string'
}

function isConnection(value: unknown): boolean {
  if (!isPlainObject(value)) return false
  return typeof value.enabled === 'boolean' && stringPair(value, 'baseUrl', 'llmModel')
}

// A profile's cleanup, sort, and Transform parts come as a set (US-154).
// One malformed part makes the profile speech only, the shape every
// profile had before, so applying it never half switches a setup.
function wholeOrSpeechOnly(profile: Record<string, unknown>): Record<string, unknown> {
  const { polish, sort, transform, ...speech } = profile
  if (polish === undefined && sort === undefined && transform === undefined) return speech
  const sortOk =
    isConnection(sort) &&
    ((sort as Record<string, unknown>).protocol === 'chat' || (sort as Record<string, unknown>).protocol === 'decide') &&
    typeof (sort as Record<string, unknown>).threshold === 'number'
  if (!isConnection(polish) || !sortOk || !isConnection(transform)) return speech
  return profile
}

function sanitizeEntryLists(out: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(out.dictionary)) {
    out.dictionary = out.dictionary.filter((e) => stringPair(e, 'from', 'to'))
  }
  if (Array.isArray(out.expansions)) {
    out.expansions = out.expansions.filter((e) => stringPair(e, 'trigger', 'text'))
  }
  // Anything unknown means Automatic: a damaged file must never quietly
  // stop security fixes.
  if ('updates' in out && !UPDATE_MODES.includes(out.updates as UpdateMode)) out.updates = 'auto'
  if ('micMode' in out && out.micMode !== 'press') out.micMode = 'ready'
  if (Array.isArray(out.trustedHttpHosts)) {
    out.trustedHttpHosts = out.trustedHttpHosts.filter((host) => typeof host === 'string')
  }
  // Reminder times feed a scheduler that runs every minute, so a
  // non-string here would throw on a timer forever (review gate
  // 2026-09-21), the same class of failure the entry lists guard.
  const notes = out.notes as Record<string, unknown> | undefined
  const reminders = notes?.reminders as Record<string, unknown> | undefined
  if (reminders && Array.isArray(reminders.times)) {
    reminders.times = reminders.times.filter((t) => typeof t === 'string')
  }
  // The threshold is a probability: anything outside 0..1 would hold
  // every line or none forever with no option to show for it.
  const connection = notes?.connection as Record<string, unknown> | undefined
  if (connection && typeof connection.threshold === 'number') {
    const t = connection.threshold
    connection.threshold = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0.5
  }
  // A typing speed outside the honest band would make time back read
  // as hours per take or as nothing at all; the same clamp the math uses.
  const timeBack = out.timeBack as Record<string, unknown> | undefined
  if (timeBack) timeBack.typingWpm = clampTypingWpm(timeBack.typingWpm)
  // A zoom off the steps (a hand edit, a corrupt file) would leave the
  // window too small or too big to read; snap it to the nearest step.
  if ('windowZoom' in out) out.windowZoom = normalizeZoom(out.windowZoom)
  // A theme that no longer exists, or a look choice outside its set,
  // falls back to the default rather than wearing nothing (US-151).
  const cosmetics = out.cosmetics as Record<string, unknown> | undefined
  if (cosmetics) {
    cosmetics.uiTheme = normalizeTheme(cosmetics.uiTheme)
    cosmetics.ground = normalizeGround(cosmetics.ground)
    cosmetics.glass = normalizeGlass(cosmetics.glass)
    cosmetics.motion = normalizeMotion(cosmetics.motion)
  }
  // A look outside the three would leave the pill undrawn.
  const overlay = out.overlay as Record<string, unknown> | undefined
  if (overlay) {
    overlay.look = normalizeOverlayLook(overlay.look)
    overlay.loopLevel = normalizeLoopLevel(overlay.loopLevel)
  }
  const provider = out.provider as Record<string, unknown> | undefined
  if (provider && Array.isArray(provider.profiles)) {
    const profiles = provider.profiles
      .filter(
        (p) =>
          stringPair(p, 'id', 'name') &&
          stringPair(p, 'baseUrl', 'sttModel') &&
          typeof (p as Record<string, unknown>).llmModel === 'string'
      )
      .map((p) => wholeOrSpeechOnly(p as Record<string, unknown>))
    provider.profiles = profiles
    // A pointer at a profile that is gone points at nothing.
    if (typeof provider.activeProfile === 'string' && !profiles.some((p) => p.id === provider.activeProfile)) {
      provider.activeProfile = ''
    }
  }
  return out
}

/** Mask an API key for display: never send the real key to a renderer. */
export function maskKey(key: string): string {
  if (key.length <= 8) return '••••'
  return `${key.slice(0, 4)}…${key.slice(-4)}`
}
