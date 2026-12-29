import { z } from 'zod'

import {
  checkAndEnforceGuestLimit,
  getClientIp
} from '@/lib/rate-limit/guest-limit'
import {
  judgeClaims,
  MAX_CLAIMS,
  pickJudgeModel,
  summarizeVerdicts
} from '@/lib/source-check'

export const maxDuration = 60

const bodySchema = z.object({
  claims: z
    .array(
      z.object({
        text: z.string().min(1).max(1000),
        sources: z
          .array(
            z.object({
              title: z.string().max(500),
              url: z.string().max(2000),
              content: z.string().max(8000)
            })
          )
          .max(6)
      })
    )
    .min(1)
    .max(MAX_CLAIMS)
})

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return Response.json(
      { error: 'Invalid source check request' },
      { status: 400 }
    )
  }

  // One check per answer, so a few times the answer cap is plenty.
  const daily = Number(process.env.GUEST_CHAT_DAILY_LIMIT) || 20
  const limited = await checkAndEnforceGuestLimit(
    getClientIp(req),
    'source-check',
    daily * 3
  )
  if (limited) return limited

  if (!pickJudgeModel()) {
    return Response.json(
      { error: 'No judge model is configured' },
      { status: 503 }
    )
  }

  try {
    const verdicts = await judgeClaims(
      parsed.data.claims,
      undefined,
      req.signal
    )
    return Response.json({ verdicts, summary: summarizeVerdicts(verdicts) })
  } catch (error) {
    console.error('[source-check] judge failed:', error)
    return Response.json({ error: 'Source check failed' }, { status: 502 })
  }
}
