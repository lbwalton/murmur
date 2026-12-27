// SPDX-License-Identifier: GPL-3.0-only
// shared/polish-vectors.json is the iPhone's answer key (ios/prd.json
// IOS-007): the judge in llm.ts, run with the iPhone's checks, must give
// exactly these answers. The desktop app has takebacks rules MurmurCore
// does not have yet (IOS-036); llm.test.ts holds those.
// MURMUR_WRITE_VECTORS=1 writes the judge's answer into every validate
// case first, so each expected answer is its own (IOS-030).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { dictionaryHint } from '../../shared/dictionary'
import { IPHONE_CHECKS, validatePolish } from './llm'

interface ValidateCase {
  name: string
  input: string
  candidate: string
  smartLists: boolean
  corrections: boolean
  ok: boolean
  text?: string
  reason?: string
}

interface HintCase {
  name: string
  entries: Array<{ from: string; to: string }>
  hint: string | null
}

const file = join(__dirname, '../../../shared/polish-vectors.json')

if (process.env.MURMUR_WRITE_VECTORS) {
  const data = JSON.parse(readFileSync(file, 'utf8')) as { validate: ValidateCase[] }
  data.validate = data.validate.map(({ name, input, candidate, smartLists, corrections }) => {
    const verdict = validatePolish(input, candidate, { smartLists, corrections, checks: IPHONE_CHECKS })
    const answer = verdict.ok ? { ok: true, text: verdict.text } : { ok: false, reason: verdict.reason }
    return { name, input, candidate, smartLists, corrections, ...answer }
  })
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
}

const vectors = JSON.parse(readFileSync(file, 'utf8')) as { validate: ValidateCase[]; hints: HintCase[] }

describe('shared/polish-vectors.json by the shared judge', () => {
  it.each(vectors.validate.map((v) => [v.name, v] as const))('%s', (_name, v) => {
    const expected = v.ok ? { ok: true, text: v.text } : { ok: false, reason: v.reason }
    expect(
      validatePolish(v.input, v.candidate, { smartLists: v.smartLists, corrections: v.corrections, checks: IPHONE_CHECKS })
    ).toEqual(expected)
  })

  it('names every case once and says whether corrections is on', () => {
    expect(new Set(vectors.validate.map((v) => v.name)).size).toBe(vectors.validate.length)
    expect(vectors.validate.every((v) => typeof v.corrections === 'boolean')).toBe(true)
  })

  it.each(vectors.hints.map((h) => [h.name, h] as const))('hint: %s', (_name, h) => {
    expect(dictionaryHint(h.entries)).toBe(h.hint)
  })
})
