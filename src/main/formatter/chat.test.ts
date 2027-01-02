// SPDX-License-Identifier: GPL-3.0-only
import { beforeEach, describe, expect, it } from 'vitest'
import { forgetTemperatureRefusals, postChat } from './chat'
import { type PolishConfig, polishTranscript } from './llm'
import { transformText } from './transform'

const cfg: PolishConfig = { baseUrl: 'https://api.openai.com/v1/', model: 'gpt-5.6-luna', apiKey: 'k' }
const messages = [{ role: 'user', content: 'hi' }]

type Body = { model: string; temperature?: number; messages: unknown }

// OpenAI's answer when a model that reasons is sent any temperature but 1.
const REFUSAL = {
  error: {
    message: "Unsupported value: 'temperature' does not support 0.2 with this model. Only the default (1) value is supported.",
    param: 'temperature',
    code: 'unsupported_value'
  }
}

/** A provider whose model answers only when no temperature is sent. */
function picky(content: string): { fetchImpl: typeof fetch; bodies: Body[]; urls: string[] } {
  const bodies: Body[] = []
  const urls: string[] = []
  const fetchImpl = (async (url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Body
    bodies.push(body)
    urls.push(String(url))
    if (body.temperature !== undefined) return new Response(JSON.stringify(REFUSAL), { status: 400 })
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })
  }) as typeof fetch
  return { fetchImpl, bodies, urls }
}

/** A provider that answers every request with 1 status. */
function always(status: number): { fetchImpl: typeof fetch; bodies: Body[] } {
  const bodies: Body[] = []
  const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)) as Body)
    return new Response('{"error":{"message":"no"}}', { status })
  }) as typeof fetch
  return { fetchImpl, bodies }
}

const signal = new AbortController().signal

beforeEach(forgetTemperatureRefusals)

describe('postChat (US-211)', () => {
  it('sends the temperature once when the model takes it', async () => {
    const model = always(200)
    expect((await postChat(cfg, messages, 0.2, { fetchImpl: model.fetchImpl, signal })).status).toBe(200)
    expect(model.bodies).toEqual([{ model: cfg.model, temperature: 0.2, messages }])
  })

  it('asks again without the temperature when the model refuses it', async () => {
    const model = picky('hello')
    expect((await postChat(cfg, messages, 0.2, { fetchImpl: model.fetchImpl, signal })).status).toBe(200)
    expect(model.bodies.map((body) => body.temperature)).toEqual([0.2, undefined])
    expect(model.bodies[1]).toEqual({ model: cfg.model, messages })
    expect(model.urls[1]).toBe('https://api.openai.com/v1/chat/completions')
  })

  it('remembers, so the next take goes out once', async () => {
    const model = picky('hello')
    await postChat(cfg, messages, 0.2, { fetchImpl: model.fetchImpl, signal })
    await postChat(cfg, messages, 0.2, { fetchImpl: model.fetchImpl, signal })
    expect(model.bodies.map((body) => body.temperature)).toEqual([0.2, undefined, undefined])
  })

  it('remembers per provider and model', async () => {
    const model = picky('hello')
    await postChat(cfg, messages, 0.2, { fetchImpl: model.fetchImpl, signal })
    await postChat({ ...cfg, model: 'other' }, messages, 0.2, { fetchImpl: model.fetchImpl, signal })
    await postChat({ ...cfg, baseUrl: 'https://b.example/v1' }, messages, 0.2, { fetchImpl: model.fetchImpl, signal })
    expect(model.bodies.map((body) => body.temperature)).toEqual([0.2, undefined, 0.2, undefined, 0.2, undefined])
  })

  it('a 400 about something else comes back readable and is not remembered', async () => {
    const model = always(400)
    const response = await postChat(cfg, messages, 0.2, { fetchImpl: model.fetchImpl, signal })
    expect(response.status).toBe(400)
    expect(await response.text()).toContain('no')
    expect(model.bodies).toHaveLength(2)
    await postChat(cfg, messages, 0.2, { fetchImpl: model.fetchImpl, signal })
    expect(model.bodies[2].temperature).toBe(0.2)
  })

  it.each([401, 404, 413, 429, 500])('a %i is never sent twice', async (status) => {
    const model = always(status)
    await postChat(cfg, messages, 0.2, { fetchImpl: model.fetchImpl, signal })
    expect(model.bodies).toHaveLength(1)
  })
})

describe('the callers get words from a model that refuses a temperature (US-211)', () => {
  it('cleanup', async () => {
    const { fetchImpl, bodies } = picky('Send the report to Siobhan.')
    expect(await polishTranscript('send the report to Siobhan', cfg, { fetchImpl })).toBe('Send the report to Siobhan.')
    expect(bodies.map((body) => body.temperature)).toEqual([0.2, undefined])
  })

  it('transform', async () => {
    const { fetchImpl, bodies } = picky('Call the dentist.')
    expect(await transformText('fix this', 'call the dentist', cfg, { fetchImpl })).toMatchObject({ ok: true })
    expect(bodies.map((body) => body.temperature)).toEqual([0.3, undefined])
  })

  it('both requests share 1 time limit', async () => {
    const fetchImpl = ((_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Body
      if (body.temperature !== undefined) return Promise.resolve(new Response('{}', { status: 400 }))
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      })
    }) as typeof fetch
    let why = ''
    const out = await polishTranscript('send the report', cfg, { fetchImpl, timeoutMs: 20, onFallback: (r) => (why = r) })
    expect([out, why]).toEqual([null, 'timeout'])
  })
})
