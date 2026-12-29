import { Redis } from '@upstash/redis'

// Scout: guests are the only users, so the cap is always on.
const DEFAULT_GUEST_DAILY_LIMIT = 20

function getGuestDailyLimit(): number {
  const raw = process.env.GUEST_CHAT_DAILY_LIMIT
  const parsed = raw ? Number(raw) : DEFAULT_GUEST_DAILY_LIMIT
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_GUEST_DAILY_LIMIT
  }
  return Math.floor(parsed)
}

function getNextMidnightTimestamp(): number {
  const midnight = new Date()
  midnight.setUTCHours(24, 0, 0, 0)
  return midnight.getTime()
}

// shortcut: without Upstash the count lives in this process only, so each
// serverless instance keeps its own tally. Set UPSTASH_REDIS_REST_* for a
// shared count across instances.
const memoryCounts = new Map<string, number>()

async function increment(key: string): Promise<number> {
  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    if (memoryCounts.size > 50_000) memoryCounts.clear()
    const count = (memoryCounts.get(key) ?? 0) + 1
    memoryCounts.set(key, count)
    return count
  }

  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN
  })
  const count = await Promise.race([
    redis.incr(key),
    new Promise<number>((_, reject) =>
      setTimeout(() => reject(new Error('Redis timeout')), 3000)
    )
  ])
  if (count === 1) {
    await redis.expire(
      key,
      Math.floor((getNextMidnightTimestamp() - Date.now()) / 1000)
    )
  }
  return count
}

export async function checkGuestLimit(
  ip: string,
  bucket = 'chat',
  limit = getGuestDailyLimit()
): Promise<{
  allowed: boolean
  remaining: number
  resetAt: number
  limit: number
}> {
  const dateKey = new Date().toISOString().split('T')[0]
  const key = `rl:guest:${bucket}:${ip}:${dateKey}`
  try {
    const count = await increment(key)
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAt: getNextMidnightTimestamp(),
      limit
    }
  } catch (error) {
    console.error('Guest rate limit check failed:', error)
    return { allowed: true, remaining: Infinity, resetAt: 0, limit }
  }
}

export function getClientIp(req: Request): string | null {
  const forwardedFor = req.headers.get('x-forwarded-for') || ''
  return (
    forwardedFor.split(',')[0]?.trim() || req.headers.get('x-real-ip') || null
  )
}

export async function checkAndEnforceGuestLimit(
  ip: string | null,
  bucket = 'chat',
  limit = getGuestDailyLimit()
): Promise<Response | null> {
  if (!ip) return null

  const result = await checkGuestLimit(ip, bucket, limit)
  if (!result.allowed) {
    // "daily limit" is the phrase the client error classifier keys on.
    return new Response(
      JSON.stringify({
        error: `Daily limit reached: ${result.limit} questions per day on the free demo. It resets at midnight UTC.`,
        remaining: 0,
        resetAt: result.resetAt,
        limit: result.limit
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'X-RateLimit-Limit': String(result.limit),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(result.resetAt)
        }
      }
    )
  }

  return null
}
