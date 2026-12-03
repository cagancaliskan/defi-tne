/* lib/db/client.ts excuses ONE failure when it reads the clock override: 42P01, undefined_table
   (debt-register #37, Round 4 · Part 2). Anything else — a refused connection, a permission error,
   a timeout — is thrown, so a process never starts on a clock it could not check. */
import { describe, expect, it } from 'vitest'

/* The module builds its pools on import (lazily: nothing connects until a query runs), so they need a
   URL to parse. An unreachable one is enough: this test never sends a query. */
process.env.DATABASE_URL ??= 'postgres://unit:unit@127.0.0.1:1/none'
process.env.DATABASE_MIGRATOR_URL ??= 'postgres://unit:unit@127.0.0.1:1/none'
process.env.DATABASE_AUTH_URL ??= 'postgres://unit:unit@127.0.0.1:1/none'
const { assertClockCoherent, ClockIncoherentError, isMissingRelation } = await import('@/lib/db/client')

const REAL = { NODE_ENV: 'development' } as const
const failing = (e: unknown) => ({ unsafe: async () => Promise.reject(e) })
const withCode = (code: string, message = 'x') => Object.assign(new Error(message), { code })

describe('isMissingRelation', () => {
  it('is true for 42P01 on the error or anywhere on its cause chain, and for nothing else', () => {
    expect(isMissingRelation(withCode('42P01'))).toBe(true)
    expect(isMissingRelation(new Error('Failed query', { cause: withCode('42P01') }))).toBe(true)
    expect(isMissingRelation(new Error('a', { cause: new Error('b', { cause: withCode('42P01') }) }))).toBe(true)
    expect(isMissingRelation(withCode('42501'))).toBe(false)
    expect(isMissingRelation(withCode('08006'))).toBe(false)
    expect(isMissingRelation(new Error('connection refused'))).toBe(false)
    expect(isMissingRelation(undefined)).toBe(false)
    expect(isMissingRelation('42P01')).toBe(false)
  })
})

describe('assertClockCoherent reads the override and excuses only a missing table', () => {
  it('a missing table is no override', async () => {
    await expect(assertClockCoherent({ sql: failing(withCode('42P01', 'relation "ops.clock_override" does not exist')), env: REAL })).resolves.toBeUndefined()
  })

  it('every other failure is thrown, not read as "no override"', async () => {
    await expect(assertClockCoherent({ sql: failing(new Error('connection refused')), env: REAL })).rejects.toThrow('connection refused')
    await expect(assertClockCoherent({ sql: failing(withCode('42501', 'permission denied')), env: REAL })).rejects.toThrow('permission denied')
  })

  it('a row still raises ClockIncoherentError, and production never checks', async () => {
    const row = { unsafe: async () => [{ now_at: '2026-09-14T09:00:00.000Z' }] }
    await expect(assertClockCoherent({ sql: row, env: REAL })).rejects.toBeInstanceOf(ClockIncoherentError)
    await expect(assertClockCoherent({ sql: failing(new Error('never read')), env: { NODE_ENV: 'production' } })).resolves.toBeUndefined()
  })
})
