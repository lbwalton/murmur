// SPDX-License-Identifier: GPL-3.0-only
// The one chat request cleanup, Transform and notes sorting send. murmur
// asks for a low temperature so a model stays close to the words, but
// models that reason can refuse any temperature except their default with
// a 400. OpenAI's reference for this endpoint says to omit it "if your
// model and reasoning effort require the default of 1", and its GPT-5.6
// and GPT-6 Luna reason unless told not to (checked 2026-12-31).
// Cleanup fails open, so that refusal used to look like a model that
// never changed anything. A 400 is asked once more without the
// temperature, inside the same time limit, and a model that answers then
// is remembered until quit, so only its first request costs 2 trips.
import type { PolishConfig } from './llm'

export type ChatMessage = { role: string; content: string }

const refusesTemperature = new Set<string>()

/** For tests: every model takes a temperature again. */
export function forgetTemperatureRefusals(): void {
  refusesTemperature.clear()
}

export async function postChat(
  cfg: PolishConfig,
  messages: readonly ChatMessage[],
  temperature: number,
  { fetchImpl, signal }: { fetchImpl: typeof fetch; signal: AbortSignal }
): Promise<Response> {
  const url = `${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`
  const send = (withTemperature: boolean): Promise<Response> =>
    fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ model: cfg.model, ...(withTemperature ? { temperature } : {}), messages }),
      signal
    })
  const model = `${url} ${cfg.model}`
  if (refusesTemperature.has(model)) return send(false)
  const first = await send(true)
  if (first.status !== 400) return first
  const second = await send(false)
  if (second.ok) refusesTemperature.add(model)
  return second
}
