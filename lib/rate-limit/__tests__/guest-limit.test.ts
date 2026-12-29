import { beforeEach, describe, expect, it, vi } from 'vitest'

import { checkAndEnforceGuestLimit } from '@/lib/rate-limit/guest-limit'

const mockRedisIncr = vi.fn()
const mockRedisExpire = vi.fn()

vi.mock('@upstash/redis', () => ({
  Redis: vi.fn().mockImplementation(function () {
    return {
      incr: mockRedisIncr,
      expire: mockRedisExpire
    }
  })
}))

describe('checkAndEnforceGuestLimit', () => {
  beforeEach(() => {
    mockRedisIncr.mockReset()
    mockRedisExpire.mockReset()
    process.env.MORPHIC_CLOUD_DEPLOYMENT = 'true'
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.com'
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token'
    delete process.env.GUEST_CHAT_DAILY_LIMIT
  })

  it('returns null when ip is missing', async () => {
    const response = await checkAndEnforceGuestLimit(null)
    expect(response).toBeNull()
  })

  it('returns 429 when over the default limit', async () => {
    mockRedisIncr.mockResolvedValue(21)
    mockRedisExpire.mockResolvedValue(1)

    const response = await checkAndEnforceGuestLimit('1.2.3.4')
    expect(response).not.toBeNull()
    expect(response?.status).toBe(429)
    const body = await response!.json()
    expect(body.error).toMatch(/daily limit/i)
    expect(body.limit).toBe(20)
  })

  it('uses configured limit when set', async () => {
    process.env.GUEST_CHAT_DAILY_LIMIT = '5'
    mockRedisIncr.mockResolvedValue(6)
    mockRedisExpire.mockResolvedValue(1)

    const response = await checkAndEnforceGuestLimit('5.6.7.8')
    expect(response).not.toBeNull()
    expect(response?.status).toBe(429)
    const body = await response!.json()
    expect(body.limit).toBe(5)
  })

  it('allows request under the limit', async () => {
    mockRedisIncr.mockResolvedValue(3)
    mockRedisExpire.mockResolvedValue(1)

    const response = await checkAndEnforceGuestLimit('9.9.9.9')
    expect(response).toBeNull()
  })

  it('counts in memory when Redis is not configured', async () => {
    delete process.env.UPSTASH_REDIS_REST_URL
    delete process.env.UPSTASH_REDIS_REST_TOKEN
    process.env.GUEST_CHAT_DAILY_LIMIT = '2'

    expect(await checkAndEnforceGuestLimit('7.7.7.7')).toBeNull()
    expect(await checkAndEnforceGuestLimit('7.7.7.7')).toBeNull()
    expect((await checkAndEnforceGuestLimit('7.7.7.7'))?.status).toBe(429)
    expect(await checkAndEnforceGuestLimit('8.8.8.8')).toBeNull()
    expect(mockRedisIncr).not.toHaveBeenCalled()
  })
})
