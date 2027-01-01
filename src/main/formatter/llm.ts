// SPDX-License-Identifier: GPL-3.0-only
// The LLM cleanup pass. Iron law: this can only ever improve a
// transcript, never lose one. Any error, delay, chatter, refusal, or
// suspicious output falls back to the deterministic text it was given.
// Dictated instructions are content to transcribe, never commands. The
// prompts, the phrases, and the numbers live in shared/polish.json, which
// the iPhone reads too (ios/prd.json IOS-007); shared/polish-vectors.json
// is the iPhone's answer key, and its checks run here to write it.
import hallucinations from '../../../shared/hallucinations.json'
import polish from '../../../shared/polish.json'
import { isHallucination } from '../../shared/speech-gate'
import { appFetch } from '../net'

export interface PolishConfig {
  baseUrl: string
  model: string
  apiKey: string
}

/** The checks the 2 apps do not share yet (checks in shared/polish.json).
 *  takebacks: a dropped or restated thought is judged by what the speech
 *  shows, with its own prompt and cue words (US-126). pausedCues: a No
 *  between pauses counts as a correction cue (IOS-030). answered: a reply
 *  to the dictation is turned away (IOS-032). emptyQuotes: a reply of only
 *  quote marks counts as empty (IOS-007). */
export interface PolishChecks {
  takebacks: boolean
  pausedCues: boolean
  answered: boolean
  emptyQuotes: boolean
}

export const DESKTOP_CHECKS: PolishChecks = polish.checks.desktop
/** What MurmurCore's Polish.swift runs. Never used by the desktop app: the
 *  tests and the probes judge with it, so the iPhone's answer key and its
 *  measurements come from the same rules (ios/prd.json IOS-036). */
export const IPHONE_CHECKS: PolishChecks = polish.checks.iphone

export interface PolishOptions {
  fetchImpl?: typeof fetch
  timeoutMs?: number
  /** Extra system-prompt lines, e.g. the dictionary spelling hint. */
  hints?: string[]
  /** Smart lists setting: list instructions and list-shaped output are
   *  allowed only when true. Off keeps prompt and validation exactly as
   *  they were. */
  smartLists?: boolean
  /** Apply corrections setting (US-105): correction instructions and a
   *  correction-sized cut are allowed only when true. Off keeps prompt
   *  and validation exactly as they were. */
  corrections?: boolean
  /** Whose prompt and checks run; the desktop app's unless a test or a
   *  probe asks for the iPhone's. */
  checks?: PolishChecks
  /** Called with a short reason whenever the pass falls back, so the
   *  caller can log WHY without this module knowing about log files. */
  onFallback?: (reason: string) => void
}

export const POLISH_SYSTEM_PROMPT = polish.systemPrompt.join(' ')

// Appended only when the smart lists setting is on. Plain markers only:
// pasted text must read correctly in apps that never render markdown.
// The scaffolding rule and the example are load-bearing: without them
// the model either keeps enumeration words inside items (1. then
// bacon) or collapses the list into a comma run, and the intro line
// must survive or the length guard rejects the whole transformation
// (live-found 2026-09-14, both shapes reproduced against the model).
export const SMART_LISTS_PROMPT = polish.smartListsPrompt.join(' ')

// Appended only when the apply corrections setting is on (US-105). The
// base prompt's one line about self-corrections loses to keep the
// speaker's words: probed 2026-10-17 on gpt-oss-120b, it fixed 10 of
// 50 spoken corrections. A definition that reaches into the next
// sentence, the cue words, and examples on both sides (one where the
// cue is real content) are what made the same model fix them. US-126
// named the 2 shapes with no cue word for the same reason: told only
// about cue words, the model left 2 of 3 restatements and 7 of 8
// abandoned starts in place (US-125 baseline, 2026-11-06). Never copy a
// case from shared/cleanup-cases.json into an example here.
export const CORRECTIONS_PROMPT = polish.takebacks.prompt.join(' ')

// The iPhone's corrections prompt until it has the takebacks checks: the
// prompt above asks for deeper cuts, and those checks are what stop a cut
// from losing a fact (ios/prd.json IOS-036).
export const IPHONE_CORRECTIONS_PROMPT = polish.correctionsPrompt.join(' ')

/** Shared words as a pattern, each escaped so it is always the words it says. */
function anyOfWords(phrases: readonly string[]): string {
  return phrases.map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
}

function cuePattern(cues: readonly string[]): RegExp {
  return new RegExp(`\\b(?:${anyOfWords(cues)})\\b`, 'g')
}

// The cue words a spoken correction turns on (correctionCues, and
// takebacks.cues for the shapes US-126 added), matched whole and case
// blind. A correction cut has to remove at least one of them; that is
// how validation tells a correction from a model deleting content. No
// is not on this list: no problem and no one are so common that dropping
// one must never unlock a deep cut (review gate, 2026-10-17). Only a no
// set off by punctuation on both sides counts, at its own place in the
// speech, and never as the first word (bareNos below, and
// pausedCueCount for the iPhone).
const CORRECTION_CUE = cuePattern([...polish.correctionCues, ...polish.takebacks.cues])
const IPHONE_CORRECTION_CUE = cuePattern(polish.correctionCues)

const META_OPENERS = polish.metaOpeners

export type PolishVerdict = { ok: true; text: string } | { ok: false; reason: string }

// A list line as the smart lists prompt defines it: a dash or an
// ordered number prefix. Anything else is prose.
const LIST_LINE = /^(?:- |\d+\. )/

function isListBody(lines: string[]): boolean {
  const body = lines.slice(1).filter((line) => line.trim().length > 0)
  return body.length > 0 && body.every((line) => LIST_LINE.test(line))
}

// A whole output that IS a list: at least two list lines, and at most
// one prose line, which must be the intro at the top.
function isListShaped(lines: string[]): boolean {
  const nonEmpty = lines.filter((line) => line.trim().length > 0)
  const listLines = nonEmpty.filter((line) => LIST_LINE.test(line))
  if (listLines.length < 2) return false
  const prose = nonEmpty.filter((line) => !LIST_LINE.test(line))
  return prose.length === 0 || (prose.length === 1 && nonEmpty[0] === prose[0])
}

function listLineCount(lines: string[]): number {
  return lines.filter((line) => LIST_LINE.test(line)).length
}

// How many entries the spoken enumeration implies: the stronger of the
// enumerator-word count and the comma-run count. Word ratios cannot see
// a silently dropped item (review gate finding, 2026-09-14), but the
// speech itself says how many entries there should be. Overcounting
// from decorative commas only forces the prose fallback, the safe
// direction.
function enumeratorCount(input: string): number {
  return input.match(/\b(?:first|then|next|finally)\b/gi)?.length ?? 0
}

function impliedEntryCount(input: string, takebacks = 0): number {
  const enums = enumeratorCount(input)
  // Item-separating commas plus one: N items in comma phrasing carry
  // N minus 1 commas, and the plus one reconstructs N. A comma that
  // starts a clause instead of an item (For my grocery list, I want)
  // must not count, or a perfect list gets rejected as missing an
  // entry (live-found 2026-09-15). When the heuristics are wrong the
  // bias must OVERCOUNT: an over-rejected list falls back to prose
  // and loses nothing, while an undercounted one can silently accept
  // a dropped entry, which the iron law forbids (review gate proof,
  // same day).
  const commas = input.match(/,/g)?.length ?? 0
  const clauseCommas = input.match(/,\s*(?:i|we|you|let's|please)\b/gi)?.length ?? 0
  const itemCommas = Math.max(0, commas - clauseCommas - 2 * takebacks)
  return Math.max(enums, itemCommas >= 2 ? itemCommas + 1 : 0)
}

interface SpokenToken {
  word: string
  raw: string
}

// Words as spoken: lowercase, one apostrophe, edge punctuation off, so
// "Let’s" in the output is the "let's" the speaker said. The raw token
// keeps the punctuation the recognizer put around it. Under takebacks a
// hyphen between letters splits: first-time is the first time spoken.
function spokenTokens(value: string, takebacks = true): SpokenToken[] {
  const said = value.toLowerCase().replace(/[‘’]/g, "'")
  return (takebacks ? said.replace(/(?<=\p{L})-(?=\p{L})/gu, ' ') : said)
    .split(/\s+/)
    .map((raw) => ({ raw, word: raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') }))
    .filter((token) => token.word.length > 0)
}

function spokenWords(value: string, takebacks = true): string[] {
  return spokenTokens(value, takebacks).map((token) => token.word)
}

export function cueCount(value: string, checks: PolishChecks = DESKTOP_CHECKS): number {
  const cue = checks.takebacks ? CORRECTION_CUE : IPHONE_CORRECTION_CUE
  return spokenWords(value, checks.takebacks).join(' ').match(cue)?.length ?? 0
}

// A piece of the text that is anything but letters and numbers, the
// paused cue, a correctionPause mark, then anything but letters and
// numbers: No, and "No." are, No? and nobody, are not.
function isPausedCue(piece: string): boolean {
  const start = piece.search(/[\p{L}\p{N}]/u)
  if (start < 0) return false
  const rest = piece.slice(start)
  return polish.pausedCorrectionCues.some(
    (cue) =>
      rest.startsWith(cue) &&
      rest.length > cue.length &&
      polish.correctionPause.includes(rest[cue.length]) &&
      !/[\p{L}\p{N}]/u.test(rest.slice(cue.length + 1))
  )
}

// A paused cue is everyday speech (no problem, Is it done? No, Well, no,
// he said no.) unless it takes back what came just before, so it counts
// only with a pause on both sides: after a word that ends in a
// correctionPause mark and does not open a sentence, and once for a run
// (No, no, no,) (IOS-030).
function pausedCueCount(value: string): number {
  const pieces = value
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .split(/\s+/)
    .filter((piece) => piece.length > 0)
  const paused = pieces.map(isPausedCue)
  const last = (piece: string): string => piece[piece.length - 1]
  let count = 0
  for (let i = 2; i < pieces.length; i++) {
    const before = pieces[i - 1]
    if (
      paused[i] &&
      !paused[i - 1] &&
      /[\p{L}\p{N}]/u.test(before) &&
      polish.correctionPause.includes(last(before)) &&
      !polish.sentenceEnd.includes(last(pieces[i - 2]))
    )
      count++
  }
  return count
}

// The cues the answer dropped. A paused cue counts only when the listed
// cues all stayed (Sorry, no, takes back one thing, not two), less every
// time the answer still says the cue word: a No kept without its comma
// took nothing back, and neither did one kept while an everyday no went.
function correctionCuesDropped(input: string, answer: string, checks: PolishChecks): number {
  const listed = cueCount(input, checks) - cueCount(answer, checks)
  if (listed !== 0 || !checks.pausedCues) return listed
  const kept = spokenWords(answer, checks.takebacks).filter((word) => polish.pausedCorrectionCues.includes(word)).length
  return Math.max(0, pausedCueCount(input) - kept)
}

// Every output word was spoken, counted as a multiset: a correction
// only removes words and moves the fix into place, so a word the
// speaker never said means a rewrite, never a correction. Order is
// not checked; a reorder loses nothing.
function onlySpokenWords(input: string, output: string, takebacks: boolean): boolean {
  const left = new Map<string, number>()
  for (const word of spokenWords(input, takebacks)) left.set(word, (left.get(word) ?? 0) + 1)
  for (const word of spokenWords(output, takebacks)) {
    const count = left.get(word) ?? 0
    if (count === 0) return false
    left.set(word, count - 1)
  }
  return true
}

// Small words two sentences share by chance, so sharing them says
// nothing about a restart.
const SMALL_WORDS = new Set(polish.takebacks.smallWords)
// Words that can sit in front of a cue without being anything to take back.
const LIGHT_WORDS = new Set(polish.takebacks.lightWords)
const NUMBER_WORD = new RegExp(`^(?:\\d[\\d:,.]*|${anyOfWords(polish.takebacks.numberWords)})$`)
// A takeback is a thought, never a page.
const MAX_CUT_WORDS = polish.takebacks.maxCutWords
// A cue explains a cut only when it closes the cut: a real hold on to the
// receipt deep inside a cut explains nothing.
const MAX_WORDS_AFTER_CUE = polish.takebacks.maxWordsAfterCue
const MAX_RESTATED_NUMBER_WORDS = polish.takebacks.maxRestatedNumberWords
// Fewer kept words than this is an answer or an obeyed instruction, not a final thought.
const MIN_KEPT_WORDS = polish.takebacks.minKeptWords

interface Speech {
  words: string[]
  endsSentence: boolean[]
  bareNos: number[]
}

function readSpeech(input: string): Speech {
  const tokens = spokenTokens(input)
  return {
    words: tokens.map((token) => token.word),
    endsSentence: tokens.map((token) => /[.?!]["')\]]*$/.test(token.raw)),
    // No alone is too common to be a cue, but set off by punctuation on
    // both sides, after something it could take back, it is 1.
    bareNos: tokens.flatMap((token, index) =>
      index > 0 && token.word === 'no' && /[,.;]$/.test(token.raw) && /[,.;?!]$/.test(tokens[index - 1].raw) ? [index] : []
    )
  }
}

/** Where each cue starts, as word positions. */
function cuePositions(words: string[]): number[] {
  const joined = words.join(' ')
  return [...joined.matchAll(CORRECTION_CUE)].map(
    (match) => joined.slice(0, match.index).split(' ').filter((word) => word.length > 0).length
  )
}

// The spans of spoken words the output left out, or null when the output
// is not the spoken words in spoken order. Walked from the end, since a
// speaker's later attempt is the one they meant.
function cutSpans(spoken: string[], kept: string[]): Array<[number, number]> | null {
  const spans: Array<[number, number]> = []
  let next = kept.length - 1
  let spanEnd = -1
  for (let index = spoken.length - 1; index >= 0; index -= 1) {
    if (next >= 0 && spoken[index] === kept[next]) {
      if (spanEnd !== -1) spans.unshift([index + 1, spanEnd + 1])
      spanEnd = -1
      next -= 1
    } else if (spanEnd === -1) {
      spanEnd = index
    }
  }
  if (next >= 0) return null
  if (spanEnd !== -1) spans.unshift([0, spanEnd + 1])
  return spans
}

// A cue that closes the cut, with something before it to take back.
function cueClosesCut({ words, bareNos }: Speech, [start, end]: [number, number]): boolean {
  const closes = (at: number): boolean => at >= start && at < end && end - at <= MAX_WORDS_AFTER_CUE + 2
  return cuePositions(words).some((at) => at > 0 && closes(at)) || bareNos.some(closes)
}

// 2 whole phrases in 1 frame can be 1 thought said twice or 2 facts: our
// Boston office closes at five, our Denver office closes at six. A
// restatement changes 1 spot, or a few words side by side, and a restart
// breaks off mid phrase. 2 facts line up word for word and differ in 2
// separate spots that carry meaning. Words alone cannot be sure, but
// keeping a stumble costs a stumble and cutting a fact loses the fact.
function differsLikeFacts(phrase: string[], other: string[]): boolean {
  if (other.length !== phrase.length || SMALL_WORDS.has(phrase[phrase.length - 1])) return false
  const changed = phrase.flatMap((word, at) => (word === other[at] ? [] : [at]))
  const spots = changed.filter((at) => !SMALL_WORDS.has(phrase[at]))
  return (
    spots.length >= 2 &&
    changed.length * 2 <= phrase.length + 1 &&
    spots[spots.length - 1] - spots[0] >= spots.length
  )
}

const FACT_JOINERS = new Set(polish.takebacks.factJoiners)

// The cut phrase against the phrase after it, or before it for an answer
// that kept the first fact. The joiners between them, 1 or a run, are part
// of neither: pay Anna on Monday and then pay Ben on Friday.
function isParallelFact({ words }: Speech, [start, end]: [number, number]): boolean {
  let from = start
  let to = end
  while (from < to && FACT_JOINERS.has(words[from])) from += 1
  while (to > from && FACT_JOINERS.has(words[to - 1])) to -= 1
  const phrase = words.slice(from, to)
  let after = end
  while (after < words.length && FACT_JOINERS.has(words[after])) after += 1
  let before = start
  while (before > 0 && FACT_JOINERS.has(words[before - 1])) before -= 1
  return (
    differsLikeFacts(phrase, words.slice(after, after + phrase.length)) ||
    (before >= phrase.length && differsLikeFacts(phrase, words.slice(before - phrase.length, before)))
  )
}

function cutAParallelFact(speech: Speech, output: string): boolean {
  const spans = cutSpans(speech.words, spokenWords(output))
  return spans !== null && spans.some((span) => !cueClosesCut(speech, span) && isParallelFact(speech, span))
}

// A cut span is a takeback only if the speech shows it: a cue that closes
// it with something before it to take back, or the words just after it
// saying the same thing again in the same sentence. Without this, a model
// that dropped a real sentence would pass as a restart.
function isTakeback(speech: Speech, [start, end]: [number, number]): boolean {
  const { words, endsSentence } = speech
  const span = words.slice(start, end)
  if (span.length > MAX_CUT_WORDS) return false
  if (cueClosesCut(speech, [start, end])) return true
  // 2 full sentences that open alike are as likely 2 facts as 1 thought
  // said twice: the server in Ohio is down. The server in Texas is up.
  if (endsSentence[end - 1]) return false
  const after = words.slice(end, end + span.length + 2)
  if (span.length >= 2 && span[0] === after[0] && span[1] === after[1]) return true
  const content = [...new Set(span)].filter((word) => !SMALL_WORDS.has(word))
  const repeated = content.filter((word) => after.includes(word))
  if (content.length > 0 && repeated.length * 2 >= content.length) return true
  // At two, two thirty, three o'clock: a number restated as a number.
  return (
    span.length <= MAX_RESTATED_NUMBER_WORDS &&
    NUMBER_WORD.test(span[span.length - 1]) &&
    NUMBER_WORD.test(words[end] ?? '')
  )
}

// What came after the last takeback is what the speaker meant, so an
// answer that fits inside the words before it kept the first attempt:
// Wire the money. No, do not wire the money. typed as Wire the money.
function keptOnlyTheFirstAttempt(speech: Speech, output: string): boolean {
  const pivot = Math.max(-1, ...cuePositions(speech.words), ...speech.bareNos)
  if (pivot <= 0) return false
  const kept = spokenWords(output)
  let matched = 0
  for (const word of speech.words.slice(0, pivot)) {
    if (matched < kept.length && kept[matched] === word) matched += 1
  }
  return kept.length > 0 && matched === kept.length
}

// A cue that opens the take has nothing before it to take back, so it is
// what the speaker meant: You know what, that is a great idea. Never mind
// the rain, the game is still on. Cutting it is never a correction.
function cutAnOpeningCue(speech: Speech, output: string): boolean {
  const spans = cutSpans(speech.words, spokenWords(output))
  if (spans === null || spans.length === 0 || spans[0][0] !== 0) return false
  const [, end] = spans[0]
  const cues = cuePositions(speech.words).filter((at) => at < end)
  return cues.length === 1 && speech.words.slice(0, cues[0]).every((word) => LIGHT_WORDS.has(word))
}

// The cut US-126 allows past the usual floors, for a thought dropped or
// restated: nothing but spoken words in spoken order, the take's last
// word still its last word, and every cut span shown by the speech to be
// a takeback. It cannot tell a true cut from a model that happens to
// keep only spoken words, so it stays narrow: most summaries and answers
// fail it, and whatever it refuses is typed in full.
function isFaithfulCut(speech: Speech, output: string): boolean {
  const kept = spokenWords(output)
  if (kept.length < MIN_KEPT_WORDS || kept[kept.length - 1] !== speech.words[speech.words.length - 1]) return false
  const spans = cutSpans(speech.words, kept)
  return spans !== null && spans.length > 0 && spans.every((span) => isTakeback(speech, span))
}

// How many entries the speaker took back: a cue with something before
// it inside its own entry. First hold on to the receipt takes nothing back.
function entriesTakenBack(input: string): number {
  return input
    .split(/\b(?:first|then|next|finally)\b/i)
    .reduce((sum, entry) => sum + cuePositions(spokenWords(entry)).filter((at) => at > 0).length, 0)
}

// With an entry taken back, every other word of the list has to stay:
// what was cut must be a takeback, or a lead-in that dissolves into the
// list shape, and enumerators never count.
function listCutIsTakeback(input: string, output: string): boolean {
  const listed = spokenTokens(input).filter((token) => !/^(?:first|then|next|finally)$/.test(token.word))
  const speech: Speech = {
    words: listed.map((token) => token.word),
    endsSentence: listed.map((token) => /[.?!]["')\]]*$/.test(token.raw)),
    bareNos: []
  }
  const spans = cutSpans(speech.words, spokenWords(output))
  if (spans === null) return false
  const leadIn = (word: string): boolean => polish.takebacks.listLeadIns.includes(word) || SMALL_WORDS.has(word)
  return spans.every(
    ([start, end]) => speech.words.slice(start, end).every(leadIn) || isTakeback(speech, [start, end])
  )
}

// A spoken number word (numberWords), or one whose hyphenated parts all
// are (twenty-first), which a cleanup may write as digits.
const NUMBER_WORDS = new Set(polish.numberWords)
function isNumberWord(word: string): boolean {
  return word.split('-').every((part) => NUMBER_WORDS.has(part))
}

function wordCounts(words: string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1)
  return counts
}

function questionMarks(value: string): number {
  return [...value].filter((ch) => polish.questionMarks.includes(ch)).length
}

// Whether the text ends in a question: it holds a questionMarks mark and
// no letter or number after the last one.
function endsAsking(value: string): boolean {
  const chars = [...value]
  let last = -1
  chars.forEach((ch, i) => {
    if (polish.questionMarks.includes(ch)) last = i
  })
  return last >= 0 && !chars.slice(last + 1).some((ch) => /[\p{L}\p{N}]/u.test(ch))
}

// Runs of spoken number words, in the order said: two hundred and fifty
// holds two runs, two hundred, then fifty.
function numberRuns(words: string[]): string[][] {
  const runs: string[][] = []
  let run: string[] = []
  for (const word of words) {
    if (isNumberWord(word)) {
      run.push(word)
    } else if (run.length > 0) {
      runs.push(run)
      run = []
    }
  }
  if (run.length > 0) runs.push(run)
  return runs
}

// A model that answered the dictation instead of cleaning it up
// (IOS-032): it says words the speaker never did, leaves out most of what
// they said, turns their question into a statement, or answers after it.
// The live probe (answers.probe.test.ts, 2026-10-22, gpt-oss-120b and
// gpt-oss-20b on Groq) set the numbers: no good cleanup added more than
// 22% new words or dropped more than a third outside a list or a
// correction cut, and every answer crossed one of those lines or the
// question mark. A cut shaped like a correction is judged by that rule
// whether or not apply corrections is on, as it was before this check.
function isAnswer(input: string, answer: string, text: string, listFloor: boolean, correctionCut: boolean, takebacks: boolean): boolean {
  const said = spokenWords(input, takebacks)
  const kept = spokenWords(answer, takebacks)
  const saidCounts = wordCounts(said)
  const keptCounts = wordCounts(kept)
  let added = 0
  let addedDigits = 0
  for (const [word, count] of keptCounts) {
    const extra = count - (saidCounts.get(word) ?? 0)
    if (extra <= 0) continue
    added += extra
    if (/[0-9]/.test(word)) addedDigits += extra
  }
  const missing = new Map<string, number>()
  let dropped = 0
  for (const [word, count] of saidCounts) {
    const gone = count - (keptCounts.get(word) ?? 0)
    if (gone <= 0) continue
    missing.set(word, gone)
    dropped += gone
  }
  // Spoken numbers written as digits count on neither side: each added
  // word holding an ASCII digit stands for one run of number words the
  // answer dropped whole, taken in the order said. 96 for twelve times
  // eight stands for twelve alone, so eight still counts as dropped.
  for (const run of numberRuns(said)) {
    if (addedDigits === 0) break
    const need = wordCounts(run)
    if (![...need].every(([word, count]) => (missing.get(word) ?? 0) >= count)) continue
    for (const [word, count] of need) missing.set(word, (missing.get(word) ?? 0) - count)
    added -= 1
    addedDigits -= 1
    dropped -= run.length
  }
  const { slack, addedShare, droppedShare } = polish.answer
  return (
    added > Math.max(slack, addedShare * kept.length) ||
    (!listFloor && !correctionCut && dropped > Math.max(slack, droppedShare * said.length)) ||
    // A take that ends in a question, answered: the question comes back as
    // a statement with a word changed, or something follows the last
    // question. A question in the middle of a longer take may lose its
    // mark to a slip fix.
    (!correctionCut &&
      endsAsking(input) &&
      ((questionMarks(input) > questionMarks(text) && added + dropped > 0) || (questionMarks(text) > 0 && !endsAsking(text))))
  )
}

/**
 * Decide whether a model response is a faithful cleanup of the input.
 * Pure and strict: when in doubt, reject, and the caller falls back.
 * checks says whose rules run: the desktop app's, unless told otherwise.
 */
export function validatePolish(
  input: string,
  candidate: string,
  opts: { smartLists?: boolean; corrections?: boolean; checks?: PolishChecks } = {}
): PolishVerdict {
  const checks = opts.checks ?? DESKTOP_CHECKS
  let text = candidate.trim()
  if (text.length === 0) return { ok: false, reason: 'empty' }

  // A whole-text quote wrapper the input did not have gets stripped.
  const quoted =
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith('“') && text.endsWith('”'))
  if (quoted && !input.trim().startsWith('"')) text = text.slice(1, -1).trim()
  // An answer of only quote marks is empty too: keeping it would replace
  // the dictation with nothing.
  if (checks.emptyQuotes && text.length === 0) return { ok: false, reason: 'empty' }

  const lower = text.toLowerCase()
  if (META_OPENERS.some((opener) => lower.startsWith(opener))) {
    return { ok: false, reason: 'meta chatter' }
  }
  if (polish.refusals.some((phrase) => lower.includes(phrase))) {
    return { ok: false, reason: 'refusal' }
  }

  // A preamble line ending in a colon before the payload is chatter,
  // with one carve-out: under smart lists, a colon intro directly over
  // list lines is the shape the prompt asks for.
  const lines = text.split('\n')
  if (lines.length > 1 && lines[0].trim().endsWith(':') && !input.includes(':')) {
    if (!(opts.smartLists && isListBody(lines))) {
      return { ok: false, reason: 'preamble line' }
    }
  }

  // Length sanity: cleanup adjusts, it does not write or delete essays.
  // List markers the smart lists prompt introduces are formatting, not
  // words, so they never count against the ratio.
  const countable = opts.smartLists ? text.replace(/^(?:- |\d+\. )/gm, '') : text
  const inputWords = input.split(/\s+/).filter((w) => w.length > 0).length
  const outputWords = countable.split(/\s+/).filter((w) => w.length > 0).length
  // Scaffolding legitimately dissolves into a list (the smart lists
  // prompt's one exception to keeping every word), so a list-shaped
  // output earns a deeper ratio floor, but ONLY when the input itself
  // enumerated (two or more implied entries) AND the output carries at
  // least that many entries: a list missing an item, or prose restyled
  // into a fake list, never rides the exception.
  const implied = opts.smartLists && isListShaped(lines) ? impliedEntryCount(input) : 0
  const earnedListFloor = implied >= 2
  // A dropped cue explains 1 entry the speaker took back (then rent a
  // car, actually skip the car), and that takeback adds 2 commas that
  // are not entries, so the count allows for both. Every other word must
  // still be there (review of US-126).
  const takenBack = checks.takebacks && opts.corrections ? cueCount(input, checks) - cueCount(countable, checks) : 0
  const forgiven = Math.min(Math.max(0, takenBack), entriesTakenBack(input))
  const entriesNeeded =
    forgiven > 0 && listCutIsTakeback(input, countable)
      ? Math.max(2, impliedEntryCount(input, takenBack) - forgiven)
      : implied
  if (earnedListFloor && listLineCount(lines) < entriesNeeded) {
    return { ok: false, reason: 'missing entries' }
  }
  // These rules apply only to a cut, with apply corrections on. An answer
  // that kept the attempt the speaker dropped, cut a cue with nothing
  // before it, or cut 1 of 2 parallel facts is refused whatever its length.
  const speech = readSpeech(input)
  const cut = checks.takebacks && opts.corrections === true && outputWords < inputWords
  if (cut && keptOnlyTheFirstAttempt(speech, countable)) return { ok: false, reason: 'kept first attempt' }
  if (cut && cutAnOpeningCue(speech, countable)) return { ok: false, reason: 'cut opening cue' }
  if (cut && cutAParallelFact(speech, countable)) return { ok: false, reason: 'cut parallel fact' }
  // A spoken correction legitimately deletes the wrong words and its
  // cue, often half a short dictation, so with apply corrections on it
  // earns the same deeper floor, but ONLY when the cut looks like a
  // correction: the speech carried a cue, the output dropped one, and
  // every output word was spoken. A cut that keeps every cue, or adds
  // words, is held to the strict floor (US-105). Each dropped cue
  // explains one wrong phrase and the cue itself, about 8 words
  // (correctionCut.perCue), plus 4 of slack for a restart
  // (correctionCut.slack). A bigger cut has to pass as a faithful cut.
  // The answered check below reads the same shape with the setting off.
  const cuesDropped = correctionCuesDropped(input, countable, checks)
  const correctionCut =
    cuesDropped > 0 &&
    inputWords - outputWords <= polish.correctionCut.slack + polish.correctionCut.perCue * cuesDropped &&
    onlySpokenWords(input, countable, checks.takebacks)
  const earnedCorrectionFloor = opts.corrections === true && correctionCut
  // A dropped or restated thought can take most of a short take with it,
  // so it passes on what the speech shows, past every length check.
  const faithfulCut = cut && isFaithfulCut(speech, countable)
  if (!faithfulCut) {
    if (inputWords >= polish.length.ratioFromWords) {
      const ratio = outputWords / inputWords
      const floor = earnedListFloor || earnedCorrectionFloor ? polish.length.listFloor : polish.length.floor
      if (ratio < floor || ratio > polish.length.ceiling) return { ok: false, reason: 'length ratio' }
    } else if (Math.abs(outputWords - inputWords) > polish.length.shortDelta) {
      return { ok: false, reason: 'length delta' }
    }
  }

  // A model that appends a polite closing the speaker never said is
  // injecting, not cleaning: reject when the output ends on a known
  // hallucination phrase the input did not end on.
  const lastSentence = (value: string): string => {
    const parts = value.trim().split(/(?<=[.!?])\s+/)
    return parts[parts.length - 1] ?? ''
  }
  if (
    isHallucination(lastSentence(text), hallucinations.phrases) &&
    !isHallucination(lastSentence(input), hallucinations.phrases)
  ) {
    return { ok: false, reason: 'appended chatter' }
  }

  // A faithful cut is the speaker's own last thought, never an answer,
  // however much of the take it drops.
  if (
    checks.answered &&
    !faithfulCut &&
    isAnswer(input, countable, text, earnedListFloor, correctionCut, checks.takebacks)
  ) {
    return { ok: false, reason: 'answered' }
  }

  return { ok: true, text }
}

/**
 * Run the cleanup model over already-deterministically-formatted text.
 * Resolves the polished text, or null for ANY failure. Never throws,
 * never retries: dictation latency matters more than a second opinion.
 */
export async function polishTranscript(
  text: string,
  cfg: PolishConfig,
  options: PolishOptions = {}
): Promise<string | null> {
  const {
    fetchImpl = appFetch,
    timeoutMs = polish.timeoutMs,
    hints = [],
    smartLists = false,
    corrections = false,
    checks = DESKTOP_CHECKS,
    onFallback
  } = options
  const fallback = (reason: string): null => {
    onFallback?.(reason)
    return null
  }
  const systemPrompt = [
    POLISH_SYSTEM_PROMPT,
    ...(smartLists ? [SMART_LISTS_PROMPT] : []),
    ...(corrections ? [checks.takebacks ? CORRECTIONS_PROMPT : IPHONE_CORRECTIONS_PROMPT] : []),
    ...hints
  ].join(' ')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(`${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: polish.temperature,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text }
        ]
      }),
      signal: controller.signal
    })
    if (!response.ok) return fallback(`http ${response.status}`)
    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>
    }
    const content = body.choices?.[0]?.message?.content
    if (typeof content !== 'string') return fallback('response missing text')
    const verdict = validatePolish(text, content, { smartLists, corrections, checks })
    if (!verdict.ok) return fallback(`validate: ${verdict.reason}`)
    // Hint-leak sentinel: hint lines all start with "Preferred spellings"
    // (see dictionaryHint), so any echo of hint text into the output is
    // detectable even when it slips the shape checks.
    if (
      hints.length > 0 &&
      verdict.text.toLowerCase().includes(polish.hintSentinel) &&
      !text.toLowerCase().includes(polish.hintSentinel)
    ) {
      return fallback('hint echo')
    }
    return verdict.text
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    return fallback(aborted ? 'timeout' : 'network')
  } finally {
    clearTimeout(timer)
  }
}
