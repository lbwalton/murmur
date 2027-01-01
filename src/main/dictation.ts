// SPDX-License-Identifier: GPL-3.0-only
// The dictation flow: hotkey events drive recording, transcription, and
// the overlay. Until insertion lands (US-011) the final text is placed
// on the clipboard, so a dictation is never silently lost.
import { clipboard } from 'electron'
import formatSpec from '../../shared/format-spec.json'
import { type FormatSpec, formatTranscript } from '../shared/formatter'
import hallucinations from '../../shared/hallucinations.json'
import {
  checkSpeech,
  hasSpeechEnergy,
  isDeadStream,
  isHallucination,
  peakLevel,
  silenceLogSuffix,
  stripTrailingHallucinations
} from '../shared/speech-gate'
import { KEEP_NO_TEXT, type SessionEvent } from '../shared/history'
import { TARGET_SAMPLE_RATE, wavSamples } from '../shared/wav'
import { cancelRecording, playCue, rearmCapture, startRecording, stopRecording } from './audio'
import { NOTE_FOLDER_HINT } from '../shared/notes'
import { resolveTransformConnection } from './formatter'
import { getSettings } from './settings'
import { KEYS_HELD_HINT, KEYS_UP_WAIT_MS } from './hotkeys/keys-up'
import { type InsertOutcome, insertText } from './insertion'
import { type NoteSaveResult, notesConfigured, saveNote } from './notes'
import { noteSaved, sortWithReceipt } from './notes/receipt'
import { rememberForSort } from './notes/sorter'
import { type LastNote, pillPlace } from '../shared/receipt'
import {
  getOverlayPhase,
  getOverlayState,
  refreshOverlayConfig,
  setOverlayPhase,
  showOverlayHint
} from './overlay'
import { SMOKE_TRANSCRIPT, saveTakeForRetry, transcribeWav } from './transcribe'
import { TRANSFORM_NO_CONNECTION_HINT, performTransform } from './transform'
import { registerSmokeCheck } from './smoke'
import type { KeepReason, ParkReason, StopReason } from './handsfree-rules'

/** Where a session's words go: the cursor, a notes file (US-050), or
 *  an instruction for the selected text (US-054). */
export type DictationKind = 'dictation' | 'note' | 'transform'

let sessionStartedAt = 0
// Whether a key is held through the live take: false for tap to start
// and stop, and from the moment a take locks hands-free (US-117).
let sessionHeld = true
// The chord that started the live session owns it: a hold on the other
// chord during a take must not stop it (each chord runs its own trigger
// machine, and both machines call in here).
let sessionKind: DictationKind = 'dictation'
// Takes cancelled with Escape whose audio is still coming back from the
// capture window (US-117). No take starts meanwhile: a result carries no
// id, so a new take's stop could be answered with the cancelled audio.
let cancelsKeeping = 0

// Whether the last stopped take holds a recording, for its notice.
let heldLastTake = false

/** Whether the take just stopped holds a recording. */
export function lastTakeHeld(): boolean {
  return heldLastTake
}

// One content-free breadcrumb per dictation outcome. Never transcript
// text, never key material; failures here never break a dictation.
async function logDictation(line: string): Promise<void> {
  try {
    const { writeAppLog } = await import('./window-watch')
    writeAppLog(`[dictation] ${line}`)
  } catch {
    // Diagnostics stay best-effort.
  }
}

/** Start a session. Returns false when nothing began (another session
 *  is live, or the note chord has no folder yet), so a toggle trigger
 *  does not flip to active over a press that did nothing. */
export function dictationStart(kind: DictationKind = 'dictation'): boolean {
  if (cancelsKeeping > 0) return false
  const phase = getOverlayPhase()
  if (
    phase !== 'idle' &&
    phase !== 'inserted' &&
    phase !== 'error' &&
    phase !== 'nospeech' &&
    phase !== 'hint' &&
    // A cancelled take's scrape is still drawing (US-117); a new take
    // may start over it.
    phase !== 'cancelled'
  ) {
    return false
  }
  if (kind === 'note' && !notesConfigured()) {
    // A chord that does nothing looks broken. Say what is missing.
    showOverlayHint(NOTE_FOLDER_HINT, 'note')
    playCue('nospeech')
    void logDictation('note chord pressed with no notes folder set')
    return false
  }
  if (kind === 'transform' && !resolveTransformConnection(getSettings())) {
    // Same rule: a transform with no model to run on says so before
    // the user spends a sentence on it.
    showOverlayHint(TRANSFORM_NO_CONNECTION_HINT, 'transform')
    playCue('nospeech')
    void logDictation('transform chord pressed with no model connection')
    return false
  }
  if (!setOverlayPhase('recording', null, { mode: kind })) return false
  sessionKind = kind
  sessionStartedAt = Date.now()
  // Read from the setting, which picks the machine that started this
  // take (hotkeys/index.ts: hold, or toggle for every chord); keep the
  // two in step if that choice ever changes.
  sessionHeld = getSettings().hotkey.mode === 'hold'
  startRecording(() => playCue(kind === 'note' ? 'noteStart' : 'start'))
  return true
}

/** The live take locked hands-free: no key is held through it now, so
 *  its speech gate wants a steady stretch (US-119). */
export function dictationLocked(): void {
  if (getOverlayPhase() === 'recording') sessionHeld = false
}

/** Guard one's verdict, with its numbers for the log line (never text):
 *  voiced time, the longest steady stretch, and whether a key was held
 *  through the take (a take that was not needs the steady stretch;
 *  US-119). */
function speechGate(samples: Float32Array, held: boolean): { speech: boolean; detail: string } {
  const check = checkSpeech(samples, TARGET_SAMPLE_RATE, { requireSteady: !held })
  return {
    speech: check.speech,
    detail: ` voiced=${check.voicedMs} steady=${check.steadyMs} held=${held ? 1 : 0}`
  }
}

/** The kind of the take recording now, or null when none is. */
export function liveSessionKind(): DictationKind | null {
  return getOverlayPhase() === 'recording' ? sessionKind : null
}

/** What became of a stopped take: its words reached their place
 *  (pasted, saved, filed, or transformed), they reached only history
 *  (the paste or the note file failed), it held no speech, its words
 *  could not be had and the audio waits in Retry, or it failed some
 *  other way (nothing began, a dead capture, a failed write). */
export type StopOutcome = 'delivered' | 'logged' | 'nospeech' | 'retry' | 'failed'

/**
 * End the live take and deliver it. With save (a hands-free take that
 * stopped on its own, US-117) a dictation is never pasted, since the
 * app in front may have changed: it goes to history only, and the
 * clipboard is left alone (paste-last brings it back). A note files
 * as usual.
 */
export async function dictationStop(
  kind: DictationKind = 'dictation',
  opts: { save?: StopReason } = {}
): Promise<StopOutcome> {
  heldLastTake = false
  if (getOverlayPhase() !== 'recording') return 'failed'
  if (sessionKind !== kind) return 'failed'
  const held = sessionHeld
  setOverlayPhase('processing')
  playCue('stop')
  const wav = await stopRecording()
  if (!wav) {
    void logDictation('capture-failed')
    setOverlayPhase('error')
    playCue('error')
    return 'failed'
  }

  // Guard one: no speech means no upload and nothing inserted.
  // The silent head and tail are then cut before upload: trailing
  // silence is what makes speech models hallucinate a "Thank you."
  // onto the end of real dictations.
  // Peak level makes every outcome diagnosable: near zero on nospeech
  // means the mic delivered nothing (muted, hijacked device); a faint
  // peak on a delivered dictation is the Whisper hallucination zone.
  let peak = 0
  let gateDetail = ''
  let upload = wav
  try {
    const samples = wavSamples(wav)
    peak = peakLevel(samples)
    const gate = speechGate(samples, held)
    gateDetail = gate.detail
    if (!gate.speech) {
      void logDictation(
        `nospeech durationMs=${Date.now() - sessionStartedAt} peak=${peak.toFixed(4)}${gateDetail}`
      )
      // A dead stream, not a quiet human (see DEAD_STREAM_PEAK). The
      // chunk watchdog cannot see this (chunks flow, they are just
      // silent), so heal here: re-arm now and the NEXT press gets a
      // live mic (live-found 2026-09-15, Wave Link took the device
      // under a warm stream and only a relaunch revived capture).
      // Worst case of a false trip is one press without its pre-roll.
      if (isDeadStream(peak)) {
        void logDictation('silent stream detected, re-arming capture')
        rearmCapture()
      }
      setOverlayPhase('nospeech')
      playCue('nospeech')
      return 'nospeech'
    }
    const { trimSilence } = await import('../shared/speech-gate')
    const { encodeWavPcm16 } = await import('../shared/wav')
    upload = encodeWavPcm16(trimSilence(samples, TARGET_SAMPLE_RATE), TARGET_SAMPLE_RATE)
  } catch {
    setOverlayPhase('error')
    playCue('error')
    return 'failed'
  }

  if (kind === 'transform') {
    // The selection is read before the instruction is transcribed, so
    // an unreadable selection sends nothing at all.
    try {
      const startedAt = sessionStartedAt
      const outcome = await performTransform({
        startedAt,
        transcribe: () => transcribeWav(upload, { kind: 'transform', startedAt }),
        onUnsent: (event) => holdRecording(upload, 'transform', startedAt, event?.at, 'too-long')
      })
      if (outcome === 'unlogged') {
        const kept = keepUnlogged(upload, 'transform', startedAt)
        void logDictation(`unlogged kind=transform kept=${kept}`)
        return kept ? 'retry' : 'failed'
      }
      return outcome === 'transformed' || outcome === 'copied' ? 'delivered' : 'failed'
    } catch (error) {
      console.error('[murmur] transform threw:', error)
      setOverlayPhase('error')
      playCue('error')
      return 'failed'
    }
  }

  const result = await transcribeWav(upload, { kind, startedAt: sessionStartedAt })
  if (!result.ok) {
    // The overlay can only say error; the log must say why. An auth
    // failure after a provider switch was undiagnosable without this
    // (live-found 2026-09-14: a Groq key sent to OpenAI showed the
    // same silent error pill as a dead microphone).
    try {
      const { getSettings } = await import('./settings')
      const { writeAppLog } = await import('./window-watch')
      const provider = getSettings().provider
      const hint =
        result.kind === 'auth'
          ? ' hint=the saved API key does not authenticate at this base URL; each provider needs its own key'
          : ''
      writeAppLog(
        `[transcribe] failed kind=${result.kind} detail=${result.detail} model=${provider.sttModel} baseUrl=${provider.baseUrl}${hint}`
      )
    } catch {
      // Diagnostics must never turn a failed dictation into a crash.
    }
    setOverlayPhase('error')
    playCue('error')
    return result.saved ? 'retry' : 'failed'
  }
  // Guard two is the provider's segment filter; guard three lives in
  // finishTranscript: empty or hallucinated
  // transcripts never insert. History records the transcript as heard.
  const heardText = result.text
  const finalText = await finishTranscript(heardText)
  if (finalText === null) {
    void logDictation(`nospeech after transcript peak=${peak.toFixed(4)}${gateDetail}${silenceLogSuffix(result.silence)}`)
    setOverlayPhase('nospeech')
    playCue('nospeech')
    return 'nospeech'
  }

  if (kind === 'note') return deliverNote(heardText, finalText, `peak=${peak.toFixed(4)}${gateDetail}`, upload)

  const startedAt = sessionStartedAt
  try {
    if (opts.save) {
      const event = await logTake({ startedAt, rawText: heardText, finalText })
      if (event === null) {
        // The take reached nothing and the log refused it, so the
        // recording is all that remains.
        const kept = keepUnlogged(upload, 'dictation', startedAt)
        void logDictation(`unlogged reason=${opts.save} kept=${kept}`)
        setOverlayPhase('error')
        playCue('error')
        return kept ? 'retry' : 'failed'
      }
      holdRecording(upload, 'dictation', startedAt, event.at, opts.save)
      // The clipboard stays the user's: Cmd+V keeps pasting what they
      // copied. The words wait in history for the paste-last shortcut.
      void logDictation(
        `delivered outcome=saved reason=${opts.save} words=${event.words}${gateDetail}${silenceLogSuffix(result.silence)}`
      )
      setOverlayPhase('inserted', event.wpm)
      playCue('insert')
      refreshOverlayConfig()
      return 'delivered'
    }
    // Only the paste is caught here: a throw must not skip the log below,
    // where the words wait for paste-last.
    let outcome: InsertOutcome
    try {
      outcome = await insertText(finalText)
    } catch (error) {
      console.error('[murmur] insertion failed:', error)
      outcome = 'error'
    }
    const event = await logTake({ startedAt, rawText: heardText, finalText })
    if (outcome === 'error') {
      const kept = event === null && keepUnlogged(upload, 'dictation', startedAt)
      holdRecording(upload, 'dictation', startedAt, event?.at, 'paste-failed')
      void logDictation(`paste-failed logged=${event !== null} kept=${kept}`)
      setOverlayPhase('error')
      playCue('error')
      if (event !== null) return 'logged'
      return kept ? 'retry' : 'failed'
    } else {
      // outcome=copied means the paste keystroke failed and the text
      // waits on the clipboard: the exact trail the Windows missed
      // insertion reports need. Never the text itself.
      void logDictation(
        `delivered outcome=${outcome} words=${event?.words ?? 0} peak=${peak.toFixed(4)}${gateDetail}${silenceLogSuffix(result.silence)}`
      )
      // Learn from my fixes (US-185): only a take that was pasted is
      // followed, and only when that setting is on. Never awaited: it
      // must not hold the pill, and its failure is not the take's.
      if (outcome === 'inserted') {
        void import('./learn')
          .then(({ watchTake }) => watchTake({ raw: heardText, final: finalText }))
          .catch(() => undefined)
      }
      setOverlayPhase('inserted', event?.wpm ?? null)
      playCue('insert')
      // A session can change rank, and rank can change the belt accent.
      refreshOverlayConfig()
      return 'delivered'
    }
  } catch (error) {
    console.error('[murmur] insertion failed:', error)
    setOverlayPhase('error')
    playCue('error')
    return 'failed'
  }
}

/**
 * What a transcript becomes, shared by live takes and retries (US-068).
 * Null when it is empty or a known hallucination. Otherwise a
 * hallucinated tail appended to real speech is cut, using ONLY the
 * never-genuinely-spoken subset (review gate: a real spoken thank-you
 * sign-off must survive), then the dictionary first (raw text, so
 * capitalization comes after), deterministic formatting, the LLM pass
 * at Full level, the dictionary's exact casing re-asserted over
 * everything, and expansions. The whole stage fails open to the cleaned
 * transcript: a broken settings entry or formatter bug must never lose
 * a dictation or wedge the overlay in processing (review gate finding,
 * 2026-09-05).
 */
export async function finishTranscript(heardText: string): Promise<string | null> {
  if (isHallucination(heardText, hallucinations.phrases)) return null
  const cleanedText = stripTrailingHallucinations(heardText, hallucinations.artifactTails)
  try {
    const { applyDictionary, enforceDictionaryCasing } = await import('../shared/dictionary')
    const settings = getSettings()
    const corrected = applyDictionary(cleanedText, settings.dictionary)
    const formatting = settings.formatting
    const formatted = formatTranscript(
      corrected,
      { level: formatting.level, numbers: formatting.numbers, smartLists: formatting.smartLists },
      formatSpec as unknown as FormatSpec
    )
    const { maybePolish } = await import('./formatter')
    const { applyExpansions } = await import('../shared/expansions')
    const polished = await maybePolish(formatted)
    const cased = enforceDictionaryCasing(polished, settings.dictionary)
    return applyExpansions(cased, settings.expansions)
  } catch (error) {
    console.error('[murmur] formatting stage failed open to raw transcript:', error)
    return cleanedText
  }
}

type TakeInput = Parameters<typeof import('./history').recordSession>[0]

/** A take into history, or null when the log could not take it. A log
 *  that fails never fails the take: the words may already have landed.
 *  loggedAt is a held take's entry, which its words go back on. */
async function logTake(input: TakeInput, loggedAt?: number): Promise<SessionEvent | null> {
  try {
    if (loggedAt === undefined) {
      const { recordSession } = await import('./history')
      return recordSession(input)
    }
    const { logWords } = await import('./history')
    return logWords(input, loggedAt)
  } catch (error) {
    console.error('[murmur] could not log a take:', error)
    return null
  }
}

const UNLOGGED = { kind: 'unlogged', detail: 'the log could not be written' }

/** The log refused a take that reached nothing, so its recording goes on
 *  the Retry list whatever Keep history says. False when even that failed. */
function keepUnlogged(wav: Uint8Array, kind: DictationKind, startedAt: number): boolean {
  try {
    return saveTakeForRetry(wav, { kind, startedAt, failure: UNLOGGED }) !== null
  } catch (error) {
    console.error('[murmur] could not keep the recording:', error)
    return false
  }
}

/**
 * Under Don't keep, words that reached no app live only in memory, so
 * a quit would lose them. The recording goes on the Retry list for up
 * to 24 hours to bring them back. Its numbers are logged already, which
 * loggedAt records so a retry never counts them twice. A failure here
 * never costs the take: its words are already in memory.
 */
export function holdRecording(
  wav: Uint8Array,
  kind: DictationKind,
  startedAt: number,
  loggedAt: number | undefined,
  reason: string
): void {
  if (loggedAt === undefined || getSettings().history.retentionDays !== KEEP_NO_TEXT) return
  try {
    if (saveTakeForRetry(wav, { kind, startedAt, loggedAt, failure: { kind: 'held', detail: reason } }) === null) {
      void logDictation(`not held kind=${kind} reason=${reason}: the recordings are full`)
      return
    }
    heldLastTake = true
    void logDictation(`held kind=${kind} reason=${reason}`)
    void import('./history').then(({ heldTakeSaved }) => heldTakeSaved())
  } catch (error) {
    console.error('[murmur] could not hold the recording:', error)
  }
}

/**
 * File a note and record it: the file first (the notes folder, then
 * murmur's own data folder), history second. History keeps the words
 * even if both writes fail, so nothing is ever lost. The caller speaks
 * for the outcome: the live pill, or a retry's result.
 */
async function fileNote(
  heardText: string,
  finalText: string,
  timing: { startedAt: number; at?: number; retried?: boolean },
  loggedAt?: number
): Promise<{ saved: NoteSaveResult | null; receipt: LastNote | null; event: SessionEvent | null }> {
  let saved: NoteSaveResult | null = null
  try {
    // A retried note files under the day and time it was spoken.
    saved = saveNote(finalText, timing.at === undefined ? undefined : new Date(timing.at))
  } catch (error) {
    console.error('[murmur] note save threw:', error)
  }
  // The receipt (US-082) follows a note that is safely on disk.
  let receipt: LastNote | null = null
  try {
    if (saved?.ok) receipt = noteSaved(saved, finalText)
  } catch (error) {
    console.error('[murmur] note receipt threw:', error)
  }
  const event = await logTake({ ...timing, rawText: heardText, finalText, kind: 'note' }, loggedAt)
  return { saved, receipt, event }
}

/** The sorter runs after the words are safe; it decides for itself
 *  whether sorting is on. Nothing here waits. */
function startSort(finalText: string, saved: NoteSaveResult, receipt: LastNote | null): void {
  const forSort = { text: finalText, base: saved.base, inboxRelative: saved.relative, when: saved.when }
  rememberForSort(forSort)
  void sortWithReceipt(forSort, receipt).catch((error) => console.error('[murmur] sort threw:', error))
}

/** A live note's delivery: filed and recorded, then the overlay, then
 *  the sorter once the pill has spoken. */
async function deliverNote(heardText: string, finalText: string, levels: string, wav: Uint8Array): Promise<StopOutcome> {
  const startedAt = sessionStartedAt
  const { saved, receipt, event } = await fileNote(heardText, finalText, { startedAt })
  const words = event?.words ?? 0
  if (!saved?.ok) {
    const kept = event === null && keepUnlogged(wav, 'note', startedAt)
    holdRecording(wav, 'note', startedAt, event?.at, 'note-failed')
    void logDictation(`note-failed words=${words} ${levels}`)
    setOverlayPhase('error')
    playCue('error')
    if (event !== null) return 'logged'
    return kept ? 'retry' : 'failed'
  }
  void logDictation(`delivered kind=note location=${saved.location} words=${words} ${levels}`)
  // The pill says where in words (noted to inbox); the click-through
  // link is the receipt.
  setOverlayPhase('inserted', event?.wpm ?? null, { hint: pillPlace(saved.relative, saved.location) })
  playCue('noted')
  refreshOverlayConfig()
  startSort(finalText, saved, receipt)
  return 'delivered'
}

export type RetriedDelivery =
  | {
      ok: true
      words: number
      location: 'log' | 'folder' | 'fallback' | 'history'
      /** The entry to hold the recording for: its words are in memory only. */
      heldAt: number | null
    }
  | { ok: false; failure: { kind: string; detail: string } }

/**
 * Deliver a saved take's transcript (US-068). The app the take was
 * spoken into no longer has the cursor, so nothing is pasted and no
 * pill or cue plays: a dictation goes to the log at its original time,
 * where paste-last finds it next (it is the newest entry appended), and
 * the clipboard is left alone (LB, 2026-11-01); a note files
 * like a live note under the day and time it was spoken; a transform's
 * instruction is kept unsent, since the selection it was for is gone.
 * A held take already has its numbers in the log, so its words go back
 * on that entry and nothing is counted twice.
 */
export async function deliverRetried(
  take: { kind: DictationKind; startedAt: number; savedAt: number; loggedAt?: number },
  heardText: string
): Promise<RetriedDelivery> {
  const timing = { startedAt: take.startedAt, at: take.savedAt, retried: true }
  const nothing = { ok: false as const, failure: { kind: 'nospeech', detail: 'no speech in the audio' } }
  // A retry that reaches no history is a failure, so its audio stays: it
  // is the only copy, and the caller removes it only on success.
  const unlogged = { ok: false as const, failure: UNLOGGED }
  const heldAt = (event: SessionEvent): number | null =>
    getSettings().history.retentionDays === KEEP_NO_TEXT ? event.at : null

  if (take.kind === 'transform') {
    if (isHallucination(heardText, hallucinations.phrases)) return nothing
    const { applyDictionary } = await import('../shared/dictionary')
    const spoken = stripTrailingHallucinations(heardText, hallucinations.artifactTails)
    const instruction = applyDictionary(spoken, getSettings().dictionary).trim()
    if (instruction.length === 0) return nothing
    const event = await logTake({ ...timing, rawText: heardText, finalText: instruction, kind: 'transform', unsent: true }, take.loggedAt)
    if (event === null) return unlogged
    return { ok: true, words: event.words, location: 'log', heldAt: heldAt(event) }
  }

  const finalText = await finishTranscript(heardText)
  if (finalText === null || finalText.trim().length === 0) return nothing

  if (take.kind === 'note') {
    const { saved, receipt, event } = await fileNote(heardText, finalText, timing, take.loggedAt)
    if (!saved?.ok) {
      if (event === null) return unlogged
      return { ok: true, words: event.words, location: 'history', heldAt: heldAt(event) }
    }
    startSort(finalText, saved, receipt)
    return { ok: true, words: event?.words ?? 0, location: saved.location, heldAt: null }
  }

  const event = await logTake({ ...timing, rawText: heardText, finalText }, take.loggedAt)
  if (event === null) return unlogged
  refreshOverlayConfig()
  return { ok: true, words: event.words, location: 'log', heldAt: heldAt(event) }
}

export function dictationCancel(): void {
  cancelRecording()
  setOverlayPhase('idle')
}

/** A lone tap's take (US-117): thrown away quietly, no upload, no cue,
 *  no history. Only the chord that owns the take can discard it.
 *  True when a take was discarded. */
export function dictationDiscard(kind?: DictationKind): boolean {
  if (getOverlayPhase() !== 'recording') return false
  if (kind !== undefined && sessionKind !== kind) return false
  cancelRecording()
  setOverlayPhase('idle')
  return true
}

/** What became of a take's audio headed for Retry: kept, not kept
 *  because no speech was in it, or lost (a dead capture, a failed write). */
export type KeepOutcome = 'kept' | 'nospeech' | 'failed'

/** Escape or Discard on a locked take (US-117): the pill ends in the
 *  cancel scrape and nothing is transcribed. Escape keeps the audio for
 *  Retry; Discard throws it away. Null when nothing was to be kept. */
export async function dictationCancelTake(keep: boolean): Promise<KeepOutcome | null> {
  if (getOverlayPhase() !== 'recording') return null
  // The scrape starts now, before the audio comes back.
  const kind = sessionKind
  const startedAt = sessionStartedAt
  const held = sessionHeld
  if (!keep) {
    cancelRecording()
    setOverlayPhase('cancelled')
    return null
  }
  setOverlayPhase('cancelled')
  cancelsKeeping += 1
  try {
    return await keepForRetry(await stopRecording(), kind, startedAt, held, 'cancel')
  } catch (error) {
    console.error('[murmur] cancel keep failed:', error)
    return 'failed'
  } finally {
    cancelsKeeping -= 1
  }
}

/** A stopped take's audio onto the Retry list, untranscribed. Throws
 *  when the Retry folder cannot be written; callers decide. */
async function keepForRetry(
  wav: Uint8Array | null,
  kind: DictationKind,
  startedAt: number,
  held: boolean,
  reason: KeepReason
): Promise<KeepOutcome> {
  const step = reason === 'cancel' ? 'cancel' : 'park'
  if (!wav) {
    void logDictation(`${step} capture-failed`)
    return 'failed'
  }
  const samples = wavSamples(wav)
  const gate = speechGate(samples, held)
  if (!gate.speech) {
    void logDictation(`${step} nospeech durationMs=${Date.now() - startedAt}${gate.detail}`)
    return 'nospeech'
  }
  // Trimmed like a live upload, so a retry never sends the silence
  // that breeds hallucinated sign-offs.
  const { trimSilence } = await import('../shared/speech-gate')
  const { encodeWavPcm16 } = await import('../shared/wav')
  const upload = encodeWavPcm16(trimSilence(samples, TARGET_SAMPLE_RATE), TARGET_SAMPLE_RATE)
  const saved = saveTakeForRetry(upload, {
    kind,
    startedAt,
    failure: { kind: 'parked', detail: reason }
  })
  void logDictation(`${step} ${saved === null ? 'not kept' : 'kept'}${gate.detail}`)
  return saved === null ? 'failed' : 'kept'
}

/**
 * Keep a locked take for Retry without transcribing it (US-117): on
 * sleep, shutdown, or quit there is no time or network to finish it.
 * Its audio goes on the home tab's waiting list; nothing is pasted or
 * copied, now or later. Works with the overlay window already gone.
 * True when the audio was saved; a take with no speech in it is not.
 */
export async function dictationPark(reason: ParkReason): Promise<boolean> {
  if (getOverlayPhase() !== 'recording') return false
  const kind = sessionKind
  const startedAt = sessionStartedAt
  const held = sessionHeld
  // Processing claims the take: no stop can deliver it meanwhile.
  setOverlayPhase('processing')
  try {
    return (await keepForRetry(await stopRecording(), kind, startedAt, held, reason)) === 'kept'
  } catch (error) {
    console.error('[murmur] park failed:', error)
    return false
  } finally {
    setOverlayPhase('idle')
  }
}

/**
 * Paste the newest history entry at the cursor: the paste-last chord's
 * action. Rides the whole insertion pipeline (clipboard capture,
 * keystroke, settle, restore, copy-mode fallback). A live dictation
 * owns the pipeline, so recording and processing ignore the chord.
 */
export async function pasteLastDictation(): Promise<void> {
  // The chord fires on its key going down, with its modifiers still
  // held, and a paste sent then arrives as another shortcut (Ctrl+Cmd+V
  // is not paste), so the paste waits for them to come up first; past
  // the wait nothing is pasted and the pill says to let go (US-203). A
  // press that came with a modifier the hook had wrongly kept down was
  // typing, not the chord: nothing is pasted and nothing is said
  // (US-204). The phase is read after the wait: a take may have started
  // meanwhile.
  const { waitForChordReleased } = await import('./hotkeys')
  const keysUp = await waitForChordReleased('pasteLast', KEYS_UP_WAIT_MS)
  if (keysUp === 'missed') {
    void logDictation('paste-last dropped: its keys were not down; the hook had missed a release')
    return
  }
  if (keysUp === 'held') {
    void logDictation(`paste-last modifiers still held after ${KEYS_UP_WAIT_MS}ms; nothing pasted`)
    showOverlayHint(KEYS_HELD_HINT)
    playCue('error')
    return
  }
  const phase = getOverlayPhase()
  if (phase === 'recording' || phase === 'processing') {
    void logDictation(`paste-last ignored phase=${phase}`)
    return
  }
  const { eventToPaste, isMemoryOnly } = await import('./history')
  const last = eventToPaste()
  if (!last || last.finalText.length === 0) {
    void logDictation('paste-last found nothing to paste')
    playCue('nospeech')
    return
  }
  // Content-free trail: where the entry came from and how the paste
  // went, never the text (live-found 2026-09-23, a memory-only
  // transform original was reported as pasting nothing).
  const source = isMemoryOnly(last) ? 'memory' : 'log'
  try {
    const outcome = await insertText(last.finalText)
    void logDictation(
      `paste-last outcome=${outcome} source=${source} kind=${last.kind ?? 'dictation'} chars=${last.finalText.length}`
    )
    if (outcome === 'error') playCue('error')
    else playCue('insert')
    // The words reached an app, so a recording held for them can go.
    if (outcome === 'inserted' && getSettings().history.retentionDays === KEEP_NO_TEXT) {
      const { releaseHeldTake } = await import('./retry')
      releaseHeldTake(last.at)
    }
  } catch (error) {
    console.error('[murmur] paste last dictation failed:', error)
    void logDictation(`paste-last failed source=${source}`)
    playCue('error')
  }
}

export function initDictation(): void {
  registerSmokeCheck('silenceGuard', async () => {
    const { encodeWavPcm16 } = await import('../shared/wav')
    const silent = encodeWavPcm16(new Float32Array(TARGET_SAMPLE_RATE), TARGET_SAMPLE_RATE)
    // A quiet take no key was held through, holding only knocks (its
    // hotkey taps, a desk tap), is no speech; with a second of steady
    // sound it is. A held take keeps the voiced rule alone (US-119).
    const tapped = new Float32Array(5 * TARGET_SAMPLE_RATE)
    for (const at of [0.3, 0.42, 2.5, 4.8]) {
      const start = Math.round(at * TARGET_SAMPLE_RATE)
      for (let i = 0; i < 960; i++) tapped[start + i] = 0.5 * Math.exp(-i / 320) * Math.sin(i * 0.8)
    }
    const spoken = tapped.slice()
    for (let i = 2 * TARGET_SAMPLE_RATE; i < 3 * TARGET_SAMPLE_RATE; i++) {
      spoken[i] = 0.3 * Math.sin((2 * Math.PI * 200 * i) / TARGET_SAMPLE_RATE)
    }
    return (
      !speechGate(tapped, false).speech &&
      speechGate(tapped, true).speech &&
      speechGate(spoken, false).speech &&
      !hasSpeechEnergy(wavSamples(silent), TARGET_SAMPLE_RATE) &&
      isHallucination('Thank you.', hallucinations.phrases) &&
      !isHallucination('send the invoice tomorrow', hallucinations.phrases)
    )
  })

  registerSmokeCheck('pasteLast', async () => {
    // The chord's action end to end on the synthetic pipeline: newest
    // history entry lands on the clipboard (smoke insertion is copy
    // mode). The history smoke probe has already appended an entry.
    const clipboardBefore = await clipboard.readText()
    try {
      const { readHistory, recordSession } = await import('./history')
      recordSession({
        startedAt: Date.now() - 2_000,
        rawText: 'paste last smoke probe',
        finalText: 'Paste last smoke probe.'
      })
      await pasteLastDictation()
      const delivered = await clipboard.readText()
      const events = readHistory()
      return delivered === 'Paste last smoke probe.' && events[events.length - 1]?.finalText === delivered
    } finally {
      await clipboard.writeText(clipboardBefore)
    }
  })

  registerSmokeCheck('noteLoop', async () => {
    // The note chord end to end on the synthetic pipeline: dormant
    // first (no folder set means a hint, not a recording), then a full
    // record, transcribe, format, and append into a smoke vault; the
    // other chord's stop cannot end the take, history tags the session
    // as a note, the pill says noted to inbox, and the receipt (US-082)
    // points at the file.
    const { getSettings, updateSettings } = await import('./settings')
    const { existsSync, mkdirSync, readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const { app } = await import('electron')
    const { dayKey } = await import('../shared/history')
    const before = getSettings().notes
    const vault = join(app.getPath('userData'), 'smoke-vault-loop')
    try {
      mkdirSync(vault, { recursive: true })
      updateSettings({ notes: { folder: '' } })
      const began = dictationStart('note')
      const hinted = !began && getOverlayPhase() === 'hint' && getOverlayState().mode === 'note'
      setOverlayPhase('idle')
      updateSettings({
        notes: { folder: vault, pathTemplate: 'inbox/{date}.md', entryTemplate: '- {time} {text}' }
      })
      dictationStart('note')
      if (getOverlayPhase() !== 'recording' || getOverlayState().mode !== 'note') return false
      await new Promise((resolve) => setTimeout(resolve, 500))
      await dictationStop('dictation')
      const stillRecording = getOverlayPhase() === 'recording'
      await dictationStop('note')
      const expected = formatTranscript(
        SMOKE_TRANSCRIPT,
        getSettings().formatting,
        formatSpec as unknown as FormatSpec
      )
      const file = join(vault, 'inbox', `${dayKey(Date.now())}.md`)
      const content = existsSync(file) ? readFileSync(file, 'utf8') : ''
      const { readHistory } = await import('./history')
      const events = readHistory()
      const last = events[events.length - 1]
      const { getLastNote } = await import('./notes/receipt')
      return (
        hinted &&
        stillRecording &&
        getOverlayPhase() === 'inserted' &&
        getOverlayState().mode === 'note' &&
        // The pill names where in words, and the receipt points there.
        getOverlayState().hint === 'inbox' &&
        getLastNote()?.inbox.file === file &&
        /^- \d\d:\d\d /.test(content) &&
        content.endsWith(`${expected}\n`) &&
        last?.kind === 'note' &&
        last.finalText === expected
      )
    } finally {
      updateSettings({ notes: before })
    }
  })

  registerSmokeCheck('dictationLoop', async () => {
    // Full loop against the synthetic mic and mock provider: record,
    // stop, transcribe, deliver. The user clipboard is restored after.
    const clipboardBefore = await clipboard.readText()
    try {
      dictationStart()
      if (getOverlayPhase() !== 'recording') return false
      await new Promise((resolve) => setTimeout(resolve, 500))
      await dictationStop()
      const delivered = await clipboard.readText()
      const { getSettings } = await import('./settings')
      const expected = formatTranscript(
        SMOKE_TRANSCRIPT,
        getSettings().formatting,
        formatSpec as unknown as FormatSpec
      )
      return getOverlayPhase() === 'inserted' && delivered === expected && delivered.endsWith('.')
    } finally {
      await clipboard.writeText(clipboardBefore)
    }
  })
}
