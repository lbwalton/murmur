// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest'
import bundled from '../../shared/provider-catalog.json'
import { ratesFromCatalog, validateCatalog } from './catalog'
import type { SessionEvent } from './history'
import { type RatesSpec, aggregate, dailyTotals, heatmap, sessionCostUsd, typicalDayBack, typicalShare } from './analytics'

const RATES: RatesSpec = ratesFromCatalog(validateCatalog(bundled)!)

function event(at: number, words = 100, durationMs = 60_000): SessionEvent {
  return { at, durationMs, rawText: 'r', finalText: 'f', words, wpm: 100 }
}

// A fixed "now": 2026-09-05 15:00 local.
const NOW = new Date(2026, 8, 5, 15, 0, 0).getTime()

describe('sessionCostUsd', () => {
  it('prices a minute of turbo audio plus the cleanup estimate', () => {
    const cost = sessionCostUsd({ durationMs: 60_000, words: 100 }, RATES, 'whisper-large-v3-turbo', 'openai/gpt-oss-120b')
    // STT: 60s at 0.04/hr; LLM: (100*1.35+180) in + 135 out tokens.
    const stt = (60 / 3600) * 0.04
    const llm = (315 / 1e6) * 0.33 + (135 / 1e6) * 0.71
    expect(cost).toBeCloseTo(stt + llm, 8)
  })

  it('honors the 10 second billing minimum for short takes', () => {
    const short = sessionCostUsd({ durationMs: 2_000, words: 5 }, RATES, 'whisper-large-v3-turbo', 'openai/gpt-oss-20b')
    const floor = (10 / 3600) * 0.04
    expect(short).toBeGreaterThanOrEqual(floor)
  })

  it('falls back to default rates for unknown model ids', () => {
    const cost = sessionCostUsd({ durationMs: 60_000, words: 100 }, RATES, 'mystery-stt', 'mystery-llm')
    expect(cost).toBeGreaterThan(0)
  })
})

describe('aggregate', () => {
  it('returns zeroed totals and a full zero-filled series for an empty log', () => {
    const summary = aggregate([], RATES, { now: () => NOW })
    expect(summary.lifetime).toEqual({ sessions: 0, words: 0, minutes: 0, estCostUsd: 0, avgWpm: 0, minutesBack: 0 })
    expect(summary.days.length).toBe(14)
    expect(summary.days.at(-1)?.day).toBe('2026-09-05')
    expect(summary.days.every((d) => d.sessions === 0)).toBe(true)
  })

  it('separates lifetime, month, and today across boundaries', () => {
    const today = event(new Date(2026, 8, 5, 9, 0).getTime())
    const thisMonth = event(new Date(2026, 8, 2, 9, 0).getTime())
    const lastMonth = event(new Date(2026, 7, 20, 9, 0).getTime())
    const summary = aggregate([lastMonth, thisMonth, today], RATES, { now: () => NOW })
    expect(summary.lifetime.sessions).toBe(3)
    expect(summary.month.sessions).toBe(2)
    expect(summary.today.sessions).toBe(1)
    expect(summary.lifetime.words).toBe(300)
  })

  it('fills the daily series buckets chronologically', () => {
    const twoDaysAgo = event(new Date(2026, 8, 3, 9, 0).getTime(), 50)
    const summary = aggregate([twoDaysAgo], RATES, { now: () => NOW })
    const bucket = summary.days.find((d) => d.day === '2026-09-03')
    expect(bucket?.words).toBe(50)
    expect(bucket?.sessions).toBe(1)
  })

  it('never compounds rounding across many sessions in one day', () => {
    // Five 4-second sessions: true total is 20s = 0.333 minutes, which
    // must round to 0.3 once, not creep upward via per-event rounding.
    const events = Array.from({ length: 5 }, (_, i) => event(NOW - (i + 1) * 60_000, 10, 4_000))
    const summary = aggregate(events, RATES, { now: () => NOW })
    expect(summary.days.at(-1)?.minutes).toBe(0.3)
  })

  it('computes lifetime average wpm from words over minutes', () => {
    const summary = aggregate([event(NOW - 1000, 300, 120_000)], RATES, { now: () => NOW })
    expect(summary.lifetime.avgWpm).toBe(150)
  })

  it('rounds minutes and cost without corrupting counts', () => {
    const summary = aggregate([event(NOW - 1000, 100, 90_000)], RATES, { now: () => NOW })
    expect(summary.lifetime.minutes).toBe(1.5)
    expect(Number.isInteger(summary.lifetime.sessions)).toBe(true)
  })

  it('reports minutes back at the configured typing speed in every bucket', () => {
    // 100 words in a minute: 2.5 minutes of typing at 40 wpm, so 1.5 back.
    const summary = aggregate([event(NOW - 1000)], RATES, { now: () => NOW, typingWpm: 40 })
    expect(summary.today.minutesBack).toBe(1.5)
    expect(summary.month.minutesBack).toBe(1.5)
    expect(summary.lifetime.minutesBack).toBe(1.5)
    expect(summary.days.at(-1)?.minutesBack).toBe(1.5)
  })

  it('restates minutes back when the typing speed changes', () => {
    // The same take at 100 wpm is one minute of typing, spoken in one.
    const summary = aggregate([event(NOW - 1000)], RATES, { now: () => NOW, typingWpm: 100 })
    expect(summary.today.minutesBack).toBe(0)
  })

  it('assumes 40 wpm when no typing speed is given', () => {
    const summary = aggregate([event(NOW - 1000)], RATES, { now: () => NOW })
    expect(summary.lifetime.minutesBack).toBe(1.5)
  })

  it('never shows a day or a total below zero', () => {
    // Five words over five minutes: the key was held far longer than
    // typing would take. Honest per session, floored on display.
    const slow = event(NOW - 1000, 5, 300_000)
    const summary = aggregate([slow], RATES, { now: () => NOW })
    expect(summary.today.minutesBack).toBe(0)
    expect(summary.month.minutesBack).toBe(0)
    expect(summary.lifetime.minutesBack).toBe(0)
    expect(summary.days.at(-1)?.minutesBack).toBe(0)
  })

  it('lets a slow session count against a fast one inside the same day', () => {
    const fast = event(NOW - 2000, 400, 120_000) // 10 typed minus 2 spoken: 8
    const slow = event(NOW - 1000, 5, 300_000) // 0.125 typed minus 5 spoken: -4.875
    const summary = aggregate([fast, slow], RATES, { now: () => NOW })
    // 3.125, rounded to a tenth once after the sum.
    expect(summary.today.minutesBack).toBe(3.1)
    expect(summary.days.at(-1)?.minutesBack).toBe(3.1)
  })
})

describe('dailyTotals', () => {
  it('totals the last N days from the whole log, zero-filled, oldest first', () => {
    const many = Array.from({ length: 900 }, (_, i) => event(new Date(2026, 8, 5 - (i % 30), 9, 0).getTime() + i, 10))
    const month = dailyTotals(many, 30, () => NOW)
    expect(month).toHaveLength(30)
    expect(month[0].day).toBe('2026-08-07')
    expect(month.at(-1)?.day).toBe('2026-09-05')
    expect(month.reduce((n, d) => n + d.words, 0)).toBe(9000)
    expect(month.every((d) => d.sessions === 30)).toBe(true)
    expect(dailyTotals([], 3, () => NOW).map((d) => d.words)).toEqual([0, 0, 0])
  })
})

describe('typical day', () => {
  it('is the median of the active days', () => {
    expect(typicalDayBack([4, 30, 10])).toBe(10)
    expect(typicalDayBack([4, 30, 10, 20])).toBe(15)
  })

  it('waits for three active days', () => {
    expect(typicalDayBack([])).toBeNull()
    expect(typicalDayBack([12, 40])).toBeNull()
    expect(typicalDayBack([12, 40, 7])).toBe(12)
  })

  it('never lets a day below zero pull the median down', () => {
    const day = (daysAgo: number, words: number, ms: number): ReturnType<typeof event> =>
      event(new Date(2026, 8, 5 - daysAgo, 9, 0).getTime(), words, ms)
    // Two slow days sum below zero (speaking took longer than typing
    // would have); each counts as the 0 it shows, so the median of
    // [0, 0, one, one] is half of one, not dragged lower by negatives.
    const one = aggregate([day(1, 300, 30_000)], RATES, { now: () => NOW }).days.at(-2)?.minutesBack ?? 0
    expect(one).toBeGreaterThan(0)
    const slow = [day(3, 5, 600_000), day(4, 5, 600_000)]
    const summary = aggregate([...slow, day(1, 300, 30_000), day(2, 300, 30_000)], RATES, { now: () => NOW })
    expect(summary.typicalBack).toBe(Math.round((one / 2) * 10) / 10)
  })

  it('measures the 28 days before today, and never today itself', () => {
    const day = (daysAgo: number, words: number): ReturnType<typeof event> =>
      event(new Date(2026, 8, 5 - daysAgo, 9, 0).getTime(), words, 30_000)
    const inside = [day(1, 300), day(2, 300), day(28, 300)]
    const summary = aggregate([...inside, day(0, 3000), day(29, 3000)], RATES, { now: () => NOW })
    const one = aggregate([day(1, 300)], RATES, { now: () => NOW }).days.at(-2)?.minutesBack ?? 0
    expect(one).toBeGreaterThan(0)
    expect(summary.typicalBack).toBe(one)
    expect(aggregate([day(1, 300), day(2, 300), day(0, 300)], RATES, { now: () => NOW }).typicalBack).toBeNull()
  })

  it('reads today against it, past full on a big day', () => {
    expect(typicalShare(9, 12)).toBe(0.75)
    expect(typicalShare(30, 12)).toBe(2.5)
    expect(typicalShare(0, 12)).toBe(0)
    expect(typicalShare(5, 0)).toBe(1)
  })
})

describe('heatmap', () => {
  it('lifetime pads a young profile back to a full year of cells', () => {
    const hm = heatmap([event(NOW - 1000, 200)], { now: () => NOW })
    expect(hm.days.length).toBe(365)
    expect(hm.days.at(-1)?.day).toBe('2026-09-05')
    expect(hm.days.at(-1)?.words).toBe(200)
    expect(hm.totalWords).toBe(200)
    expect(hm.period).toBe('lifetime')
  })

  it('lifetime reaches back to the first dictation when older than a year', () => {
    const first = event(new Date(2024, 2, 10, 9, 0).getTime(), 60)
    const recent = event(NOW - 1000, 40)
    const hm = heatmap([first, recent], { now: () => NOW })
    expect(hm.days[0]?.day).toBe('2024-03-10')
    expect(hm.days.at(-1)?.day).toBe('2026-09-05')
    expect(hm.days.length).toBeGreaterThan(730)
    expect(hm.totalWords).toBe(100)
    expect(hm.years).toEqual([2024, 2026])
  })

  it('renders a calendar year from January first, clipped at today', () => {
    const jan = event(new Date(2026, 0, 15, 9, 0).getTime(), 50)
    const hm = heatmap([jan], { now: () => NOW, year: 2026 })
    expect(hm.days[0]?.day).toBe('2026-01-01')
    expect(hm.days.at(-1)?.day).toBe('2026-09-05')
    expect(hm.days.find((d) => d.day === '2026-01-15')?.words).toBe(50)
    expect(hm.period).toBe(2026)
  })

  it('renders a past year in full and counts only its words', () => {
    const old = event(new Date(2025, 5, 10, 9, 0).getTime(), 80)
    const recent = event(NOW - 1000, 40)
    const hm = heatmap([old, recent], { now: () => NOW, year: 2025 })
    expect(hm.days.length).toBe(365)
    expect(hm.days[0]?.day).toBe('2025-01-01')
    expect(hm.days.at(-1)?.day).toBe('2025-12-31')
    expect(hm.totalWords).toBe(80)
    expect(hm.years).toEqual([2025, 2026])
  })

  it('offers the current year even with an empty log', () => {
    const hm = heatmap([], { now: () => NOW })
    expect(hm.years).toEqual([2026])
    expect(hm.totalWords).toBe(0)
  })
})
