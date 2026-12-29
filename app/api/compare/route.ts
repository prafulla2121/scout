import { after } from 'next/server'

import { z } from 'zod'

import {
  type LabeledSource,
  searchSources,
  streamSinglePassAnswer
} from '@/lib/answer/single-pass'
import { fetchAvailableModels } from '@/lib/models/fetch-models'
import {
  checkAndEnforceGuestLimit,
  getClientIp
} from '@/lib/rate-limit/guest-limit'
import { isTracingEnabled } from '@/lib/utils/telemetry'

import { langfuseSpanProcessor } from '@/instrumentation'

export const maxDuration = 120

const bodySchema = z.object({
  question: z.string().trim().min(3).max(500),
  models: z.tuple([z.string().max(200), z.string().max(200)])
})

export type CompareEvent =
  | { type: 'sources'; sources: LabeledSource[] }
  | { type: 'delta'; side: 0 | 1; text: string }
  | { type: 'done'; side: 0 | 1; ttftMs: number | null; totalMs: number }
  | { type: 'error'; side: 0 | 1 | null; message: string }

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return Response.json(
      { error: 'Send a question and two models.' },
      { status: 400 }
    )
  }
  const { question, models } = parsed.data

  // Only models the server itself offers, so a free-only deploy stays free.
  const offered = new Set(
    Object.values(await fetchAvailableModels())
      .flat()
      .map(m => `${m.providerId}:${m.id}`)
  )
  if (!models.every(m => offered.has(m))) {
    return Response.json(
      { error: 'Pick models from the list.' },
      { status: 400 }
    )
  }

  const limited = await checkAndEnforceGuestLimit(getClientIp(req))
  if (limited) return limited

  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: CompareEvent) =>
        controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))

      try {
        const sources = await searchSources(question)
        send({ type: 'sources', sources })

        await Promise.all(
          models.map(async (model, i) => {
            const side = i as 0 | 1
            const started = performance.now()
            let ttftMs: number | null = null
            try {
              const result = streamSinglePassAnswer({
                model,
                question,
                sources,
                abortSignal: req.signal
              })
              for await (const text of result.textStream) {
                if (!text) continue
                ttftMs ??= Math.round(performance.now() - started)
                send({ type: 'delta', side, text })
              }
              send({
                type: 'done',
                side,
                ttftMs,
                totalMs: Math.round(performance.now() - started)
              })
            } catch (error) {
              console.error(`[compare] ${model} failed:`, error)
              send({
                type: 'error',
                side,
                message: `${model} could not answer. Its free quota may be used up; try another model.`
              })
            }
          })
        )
      } catch (error) {
        console.error('[compare] search failed:', error)
        send({
          type: 'error',
          side: null,
          message: 'Search failed. Try again in a moment.'
        })
      } finally {
        controller.close()
      }
    }
  })

  if (isTracingEnabled()) after(() => langfuseSpanProcessor.forceFlush())

  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' }
  })
}
