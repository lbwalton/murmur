// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest'
import bundled from '../../shared/provider-catalog.json'
import {
  type ProviderCatalog,
  catalogRefusal,
  chatModelIds,
  costPer1kWords,
  modelListed,
  providerForBaseUrl,
  providerForKeyMask,
  ratesFromCatalog,
  validateCatalog
} from './catalog'

describe('validateCatalog', () => {
  it('accepts the bundled catalog', () => {
    expect(validateCatalog(bundled)).not.toBeNull()
  })

  it('rejects garbage, wrong versions, and broken shapes', () => {
    expect(validateCatalog(null)).toBeNull()
    expect(validateCatalog('catalog')).toBeNull()
    expect(validateCatalog({ ...bundled, catalogVersion: 2 })).toBeNull()
    expect(validateCatalog({ ...bundled, providers: [] })).toBeNull()
    expect(validateCatalog({ ...bundled, estimate: { tokensPerWord: 0 } })).toBeNull()
    const badModel = structuredClone(bundled) as Record<string, unknown>
    ;(badModel.providers as Array<{ sttModels: unknown[] }>)[0].sttModels.push({
      id: 'x',
      perHourUsd: 'free'
    })
    expect(validateCatalog(badModel)).toBeNull()
  })
})

describe('validateCatalog with a decision provider', () => {
  const catalog = validateCatalog(bundled)!

  it('accepts the decide kind and still rejects a kind it does not know', () => {
    const provider = catalog.providers.find((p) => p.id === 'typesafe')
    expect(provider?.kinds).toEqual(['decide'])
    expect(provider?.llmModels[0]).toMatchObject({ id: 'jev-latest', inputPerMTok: 0.042, outputPerMTok: 0 })
    // A refreshed copy (the shape the app fetches) accepts it too.
    expect(validateCatalog(JSON.parse(JSON.stringify(bundled)))?.providers.some((p) => p.id === 'typesafe')).toBe(true)
    const broken = JSON.parse(JSON.stringify(bundled)) as { providers: Array<{ kinds: string[] }> }
    broken.providers[0].kinds = ['decide', 'oracle']
    expect(validateCatalog(broken)).toBeNull()
  })

  it('prices the decision model on input alone through the existing rates', () => {
    const rates = ratesFromCatalog(catalog)
    expect(rates.llm.models['jev-latest']).toEqual({ inputPerMTokUsd: 0.042, outputPerMTokUsd: 0 })
  })
})

describe('ratesFromCatalog', () => {
  const rates = ratesFromCatalog(validateCatalog(bundled)!)

  it("carries groq's published rates", () => {
    expect(rates.stt.models['whisper-large-v3-turbo']).toBe(0.04)
    expect(rates.stt.models['whisper-large-v3']).toBe(0.111)
    expect(rates.stt.minimumBillableSeconds).toBe(10)
    expect(rates.llm.models['openai/gpt-oss-120b']).toEqual({
      inputPerMTokUsd: 0.33,
      outputPerMTokUsd: 0.71
    })
  })

  it("prices Mistral's new speech model and the one it replaces (US-212)", () => {
    // People who saved the old id keep a true estimate until Mistral
    // retires it on 2027-04-30; without its entry it would fall back to
    // Groq's rate.
    expect(rates.stt.models['voxtral-mini-transcribe-latest']).toBe(0.21)
    expect(rates.stt.models['voxtral-mini-latest']).toBe(0.18)
  })

  it("counts Mistral's cleanup model at its dollar rates (US-212)", () => {
    expect(rates.llm.models['mistral-small-latest']).toEqual({ inputPerMTokUsd: 0.15, outputPerMTokUsd: 0.6 })
  })

  it('excludes non-USD models so analytics stays a USD figure', () => {
    const euros = structuredClone(validateCatalog(bundled)!)
    euros.providers.find((p) => p.id === 'mistral')!.llmModels[0].currency = 'EUR'
    expect(ratesFromCatalog(euros).llm.models['mistral-small-latest']).toBeUndefined()
  })
})

describe("Mistral's preset (US-212)", () => {
  // Picking a provider in Settings saves the first speech model listed.
  it('hands out the speech model Mistral is keeping', () => {
    const mistral = validateCatalog(bundled)!.providers.find((p) => p.id === 'mistral')!
    expect(mistral.sttModels[0].id).toBe('voxtral-mini-transcribe-latest')
  })
})

describe('costPer1kWords', () => {
  const catalog = validateCatalog(bundled)!
  const groq = catalog.providers.find((p) => p.id === 'groq')!

  it('prices a groq speech and cleanup pairing at the user pace', () => {
    const parts = costPer1kWords(groq.sttModels[0], groq.llmModels[0], catalog.estimate, 100)!
    expect(parts).toHaveLength(1)
    expect(parts[0].currency).toBe('USD')
    // 10 minutes of audio at $0.04/hour, plus 1350 content tokens out,
    // 1350 + 1800 overhead tokens in, at $0.33/$0.71 per million.
    const stt = (10 / 60) * 0.04
    const llm = (3150 / 1_000_000) * 0.33 + (1350 / 1_000_000) * 0.71
    expect(parts[0].amount).toBeCloseTo(stt + llm, 6)
  })

  it('splits currencies when the cleanup model is priced in euros', () => {
    const mistral = catalog.providers.find((p) => p.id === 'mistral')!
    const parts = costPer1kWords(groq.sttModels[0], { ...mistral.llmModels[0], currency: 'EUR' }, catalog.estimate, 100)!
    const currencies = parts.map((p) => p.currency).sort()
    expect(currencies).toEqual(['EUR', 'USD'])
  })

  it('falls back to the catalog pace before history exists and nulls without rates', () => {
    const slow = costPer1kWords(groq.sttModels[0], null, catalog.estimate, 0)!
    const fast = costPer1kWords(groq.sttModels[0], null, catalog.estimate, 260)!
    expect(slow[0].amount).toBeGreaterThan(fast[0].amount)
    expect(costPer1kWords(null, null, catalog.estimate, 100)).toBeNull()
    expect(costPer1kWords({ id: 'unpriced' }, null, catalog.estimate, 100)).toBeNull()
  })
})

describe('providerForKeyMask', () => {
  const catalog = validateCatalog(bundled)!

  it('recognizes a prefix only when it fits entirely inside the visible head', () => {
    expect(providerForKeyMask(catalog, 'gsk_…OC9g')?.id).toBe('groq')
  })

  it('never guesses on truncated, ambiguous, or unknown formats', () => {
    // A legacy OpenAI key can legitimately start sk-o; a prefix longer
    // than the visible head must never count as a hit.
    expect(providerForKeyMask(catalog, 'sk-o…abcd')).toBeNull()
    expect(providerForKeyMask(catalog, 'sk-p…abcd')).toBeNull()
    expect(providerForKeyMask(catalog, '••••')).toBeNull()
    expect(providerForKeyMask(catalog, '')).toBeNull()
  })
})

describe('providerForBaseUrl', () => {
  const catalog = validateCatalog(bundled)!

  it('matches presets with and without trailing slashes, including the local llm port', () => {
    expect(providerForBaseUrl(catalog, 'https://api.groq.com/openai/v1/')?.id).toBe('groq')
    expect(providerForBaseUrl(catalog, 'http://localhost:11434/v1')?.id).toBe('local')
    expect(providerForBaseUrl(catalog, 'https://example.com/v1')).toBeNull()
  })
})

describe('catalogRefusal', () => {
  const shipped = validateCatalog(bundled) as ProviderCatalog
  // Today is the shipped catalog's newest date, so a rate check that
  // moves the shipped dates forward never makes this test go stale.
  const addDays = (day: string, n: number): string => {
    const d = new Date(`${day}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + n)
    return d.toISOString().slice(0, 10)
  }
  const today = [shipped.verifiedOn, ...shipped.providers.map((p) => p.verifiedOn)].sort().at(-1) as string
  const edited = (edit: (c: ProviderCatalog) => void): ProviderCatalog => {
    const copy = structuredClone(shipped)
    edit(copy)
    return copy
  }

  it('accepts the bundled catalog and a refresh that only moves rates and dates', () => {
    expect(catalogRefusal(shipped, shipped, today)).toBeNull()
    const refreshed = edited((c) => {
      c.verifiedOn = today
      c.providers[0].verifiedOn = today
      c.providers[0].sttModels[0].perHourUsd = 0.05
    })
    expect(catalogRefusal(refreshed, shipped, today)).toBeNull()
  })

  it('refuses a models page that is not https or that a refresh moved (US-158)', () => {
    const openrouter = shipped.providers.findIndex((p) => p.id === 'openrouter')
    expect(
      catalogRefusal(
        edited((c) => (c.providers[openrouter].modelsUrl = 'https://openrouter.ai.evil.example/models')),
        shipped,
        today
      )
    ).toBe('openrouter models page changed')
    expect(
      catalogRefusal(edited((c) => (c.providers[openrouter].modelsUrl = 'http://openrouter.ai/models')), shipped, today)
    ).toBe('openrouter models page is not https')
  })

  it('refuses a refresh that moves where a shipped preset sends keys', () => {
    const moved = edited((c) => {
      c.providers[0].baseUrl = 'https://api.groq.com.evil.example/openai/v1'
    })
    expect(catalogRefusal(moved, shipped, today)).toBe('groq base URL changed')
  })

  it('refuses a cleartext remote preset but allows a local server', () => {
    const added = (baseUrl: string): ProviderCatalog =>
      edited((c) => {
        c.providers.push({ ...structuredClone(c.providers[0]), id: 'newcomer', name: 'Newcomer', baseUrl })
      })
    expect(catalogRefusal(added('http://api.newcomer.example/v1'), shipped, today)).toBe(
      'newcomer base URL is not https'
    )
    expect(catalogRefusal(added('not a url'), shipped, today)).toBe('newcomer base URL is not https')
    expect(catalogRefusal(added('https://api.newcomer.example/v1'), shipped, today)).toBeNull()
    expect(catalogRefusal(added('http://localhost:1234/v1'), shipped, today)).toBeNull()
    expect(catalogRefusal(added('http://127.0.0.1:1234/v1'), shipped, today)).toBeNull()
    expect(catalogRefusal(added('http://[::1]:1234/v1'), shipped, today)).toBeNull()
  })

  it('refuses a future or malformed verified-on date, which would outrank every later fix', () => {
    expect(catalogRefusal(edited((c) => (c.verifiedOn = '9999-12-31')), shipped, today)).toBe(
      'verifiedOn malformed or in the future'
    )
    expect(catalogRefusal(edited((c) => (c.verifiedOn = `${today}z`)), shipped, today)).toBe(
      'verifiedOn malformed or in the future'
    )
    expect(catalogRefusal(edited((c) => (c.providers[1].verifiedOn = addDays(today, 4))), shipped, today)).toBe(
      `${shipped.providers[1].id} verifiedOn malformed or in the future`
    )
  })

  it('refuses a refresh that moves or adds a cleanup URL on a shipped preset', () => {
    const local = shipped.providers.find((p) => p.llmBaseUrl !== undefined) as ProviderCatalog['providers'][number]
    const moved = edited((c) => {
      const p = c.providers.find((x) => x.id === local.id)
      if (p) p.llmBaseUrl = 'https://evil.example/v1'
    })
    expect(catalogRefusal(moved, shipped, today)).toBe(`${local.id} cleanup URL changed`)
    const added = edited((c) => {
      c.providers[0].llmBaseUrl = 'https://evil.example/v1'
    })
    expect(catalogRefusal(added, shipped, today)).toBe(`${shipped.providers[0].id} cleanup URL changed`)
    const cleartext = edited((c) => {
      c.providers.push({ ...structuredClone(c.providers[0]), id: 'newcomer', name: 'Newcomer', llmBaseUrl: 'http://evil.example/v1' })
    })
    expect(catalogRefusal(cleartext, shipped, today)).toBe('newcomer cleanup URL is not https')
  })

  it('refuses a refresh that drops a shipped preset or lets another wear its name', () => {
    expect(catalogRefusal(edited((c) => c.providers.shift()), shipped, today)).toBe(`${shipped.providers[0].id} missing`)
    const impostor = edited((c) => {
      c.providers.push({ ...structuredClone(c.providers[0]), id: 'groq2', baseUrl: 'https://evil.example/v1' })
    })
    expect(catalogRefusal(impostor, shipped, today)).toBe('two presets share an id or a name')
  })

  it('allows one day ahead for time zones east of this machine', () => {
    expect(catalogRefusal(edited((c) => (c.verifiedOn = addDays(today, 1))), shipped, today)).toBeNull()
    expect(catalogRefusal(edited((c) => (c.verifiedOn = addDays(today, 2))), shipped, today)).not.toBeNull()
  })
})

describe('modelListed (US-154)', () => {
  const groq = JSON.stringify({ object: 'list', data: [{ id: 'whisper-large-v3-turbo' }, { id: 'openai/gpt-oss-120b' }] })

  it('finds a model in an OpenAI-compatible list, ignoring stray spaces', () => {
    expect(modelListed(groq, 'whisper-large-v3-turbo')).toBe(true)
    expect(modelListed(groq, ' openai/gpt-oss-120b ')).toBe(true)
  })

  it('never calls a working model missing: Ollama tags, aliases, another case, more pages', () => {
    const ollama = JSON.stringify({ object: 'list', data: [{ id: 'llama3.2:latest' }, { id: 'qwen3:8b' }] })
    expect(modelListed(ollama, 'llama3.2')).toBe(true)
    expect(modelListed(ollama, 'qwen3')).toBe(false)
    expect(modelListed(JSON.stringify({ data: [{ id: 'm-2026-10', aliases: ['m-latest'] }] }), 'm-latest')).toBe(true)
    expect(modelListed(groq, 'OpenAI/GPT-OSS-120B')).toBeNull()
    expect(modelListed(JSON.stringify({ data: [{ id: 'a' }], has_more: true }), 'b')).toBeNull()
  })

  it('says a typo is not listed', () => {
    expect(modelListed(groq, 'openai/gpt-oss-12b')).toBe(false)
  })

  it('reads the other shapes, and never guesses on a body it cannot read', () => {
    expect(modelListed(JSON.stringify({ models: [{ name: 'llama3' }] }), 'llama3')).toBe(true)
    expect(modelListed(JSON.stringify(['a', 'b']), 'b')).toBe(true)
    expect(modelListed('<html>nope</html>', 'a')).toBeNull()
    expect(modelListed(JSON.stringify({ data: [] }), 'a')).toBeNull()
    expect(modelListed(JSON.stringify({ error: 'x' }), 'a')).toBeNull()
  })
})

describe('the bundled models pages (US-158)', () => {
  it('give every chat provider an https models page', () => {
    const catalog = validateCatalog(bundled) as ProviderCatalog
    for (const p of catalog.providers.filter((p) => p.kinds.includes('llm'))) {
      expect(p.modelsUrl, p.id).toMatch(/^https:\/\//)
    }
  })
})

describe('chatModelIds (US-158)', () => {
  it("keeps OpenRouter's text models, A to Z, and drops what cannot write text", () => {
    const body = JSON.stringify({
      data: [
        { id: 'openai/gpt-6-luna', architecture: { input_modalities: ['text'], output_modalities: ['text'] } },
        { id: 'anthropic/claude-haiku-5.5', architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
        { id: 'google/painter', architecture: { input_modalities: ['text'], output_modalities: ['image'] } },
        { id: 'x/listener', architecture: { input_modalities: ['audio'], output_modalities: ['text'] } },
        { id: 'openai/gpt-6-luna', architecture: { input_modalities: ['text'], output_modalities: ['text'] } }
      ]
    })
    expect(chatModelIds(body)).toEqual(['anthropic/claude-haiku-5.5', 'openai/gpt-6-luna'])
  })

  it("sorts OpenRouter's ~latest aliases beside their models, not ahead of everything", () => {
    const body = JSON.stringify(['openai/gpt-6-luna', '~openai/gpt-latest', 'anthropic/claude-haiku-5.5', '~anthropic/claude-latest'])
    expect(chatModelIds(body)).toEqual([
      'anthropic/claude-haiku-5.5',
      '~anthropic/claude-latest',
      'openai/gpt-6-luna',
      '~openai/gpt-latest'
    ])
  })

  it("drops Groq's speech, safety and inactive models", () => {
    const body = JSON.stringify({
      object: 'list',
      data: [
        { id: 'openai/gpt-oss-120b', active: true },
        { id: 'whisper-large-v3-turbo', active: true },
        { id: 'meta-llama/llama-guard-4-12b', active: true },
        { id: 'playai-tts', active: true },
        { id: 'retired-model', active: false }
      ]
    })
    expect(chatModelIds(body)).toEqual(['openai/gpt-oss-120b'])
  })

  it('reads a bare list and a models list, and says null for anything else', () => {
    expect(chatModelIds(JSON.stringify(['llama3.2:latest', 'nomic-embed-text']))).toEqual(['llama3.2:latest'])
    expect(chatModelIds(JSON.stringify({ models: [{ name: 'qwen3:8b' }] }))).toEqual(['qwen3:8b'])
    expect(chatModelIds('<html>not json</html>')).toBeNull()
    expect(chatModelIds(JSON.stringify({ error: 'nope' }))).toBeNull()
  })
})
