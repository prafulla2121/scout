import { describe, expect, test, vi } from 'vitest'

import { parseVersionCheckConfig } from '../config'

describe('parseVersionCheckConfig', () => {
  test.each([
    {
      name: 'defaults when nothing is set',
      env: {},
      expected: {
        repo: 'prafulla2121/scout',
        ttlSeconds: 86400,
        disabled: false
      }
    },
    {
      name: 'repo override',
      env: { SCOUT_UPDATE_CHECK_REPO: 'acme/scout' },
      expected: {
        repo: 'acme/scout',
        ttlSeconds: 86400,
        disabled: false
      }
    },
    {
      name: 'ttl override',
      env: { SCOUT_UPDATE_CHECK_TTL_SECONDS: '3600' },
      expected: {
        repo: 'prafulla2121/scout',
        ttlSeconds: 3600,
        disabled: false
      }
    },
    {
      name: 'ttl below floor clamps to 300',
      env: { SCOUT_UPDATE_CHECK_TTL_SECONDS: '10' },
      expected: {
        repo: 'prafulla2121/scout',
        ttlSeconds: 300,
        disabled: false
      }
    },
    {
      name: 'ttl at the floor stays at 300',
      env: { SCOUT_UPDATE_CHECK_TTL_SECONDS: '300' },
      expected: {
        repo: 'prafulla2121/scout',
        ttlSeconds: 300,
        disabled: false
      }
    },
    {
      name: 'non-numeric ttl falls back to the default',
      env: { SCOUT_UPDATE_CHECK_TTL_SECONDS: 'banana' },
      expected: {
        repo: 'prafulla2121/scout',
        ttlSeconds: 86400,
        disabled: false
      }
    },
    {
      name: 'empty ttl falls back to the default',
      env: { SCOUT_UPDATE_CHECK_TTL_SECONDS: '' },
      expected: {
        repo: 'prafulla2121/scout',
        ttlSeconds: 86400,
        disabled: false
      }
    },
    {
      name: 'fractional ttl is truncated',
      env: { SCOUT_UPDATE_CHECK_TTL_SECONDS: '3600.9' },
      expected: {
        repo: 'prafulla2121/scout',
        ttlSeconds: 3600,
        disabled: false
      }
    },
    {
      name: 'disabled flag',
      env: { SCOUT_UPDATE_CHECK_DISABLED: 'true' },
      expected: {
        repo: 'prafulla2121/scout',
        ttlSeconds: 86400,
        disabled: true
      }
    },
    {
      name: 'disabled only matches the literal true',
      env: { SCOUT_UPDATE_CHECK_DISABLED: 'yes' },
      expected: {
        repo: 'prafulla2121/scout',
        ttlSeconds: 86400,
        disabled: false
      }
    }
  ])('$name', ({ env, expected }) => {
    expect(parseVersionCheckConfig(env)).toEqual(expected)
  })

  test('valid repo variants pass through', () => {
    expect(
      parseVersionCheckConfig({
        SCOUT_UPDATE_CHECK_REPO: 'acme-foundation/scout.rs'
      }).repo
    ).toBe('acme-foundation/scout.rs')
  })

  test('invalid repo values fall back to the default with a warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const invalid = [
      'https://github.com/acme/scout',
      'acme/scout/',
      'acme/scout/extra',
      'not a repo',
      'acme'
    ]
    for (const repo of invalid) {
      expect(
        parseVersionCheckConfig({ SCOUT_UPDATE_CHECK_REPO: repo }).repo
      ).toBe('prafulla2121/scout')
    }
    expect(warnSpy).toHaveBeenCalledTimes(invalid.length)

    warnSpy.mockRestore()
  })
})
