/* The adapter switchboard's bundle (Round 4 · Part 3 · Stage A, lane L1; before it, round 3 Part 4a).

   `adapters()` ALWAYS builds now. Each of the fourteen adapters is chosen by `ADAPTER_<NAME>` (adapters/select.ts holds
   the tier table; tests/unit/adapters/select.test.ts walks it), `MOCK_*=1` is the dev-only alias, and an adapter that
   cannot answer — a `real` not built yet, a switch missing in a hardened tier, a mock in production — is a stand-in
   that throws its named error when CALLED, never at boot. The demo clock is still its own question: MOCK_CLOCK unset
   or 0 is the real date.

   No database: lib/db/client (which opens its pool on import) and the mail bundle installer are replaced;
   `installMockClock` with MOCK_CLOCK≠1 never reaches either, and constructing a mock opens no connection. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/unit: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/unit: no database in this suite')
  },
  db: {},
  loadClockOverride: async () => {
    throw new Error('loadClockOverride must not run with the demo clock off')
  },
}))
vi.mock('@/lib/report/mail', () => ({ installMailBundles: async () => {} }))

import { REAL_FACTORIES, adapters, mockFlagState, refusingAdapter, resetAdapters, unavailableOf } from '@/adapters'
import { AdapterNotBuiltError, AdapterSwitchError, AdapterUnavailableError } from '@/adapters/errors'
import { ADAPTER_NAMES, adapterSwitch } from '@/adapters/select'
import { MOCK_ADAPTER_FLAGS, MOCK_FLAGS } from '@/adapters/types'
import { clock, resetClockProvider, SystemClock } from '@/lib/clock'

const KEYS = [...MOCK_FLAGS, ...ADAPTER_NAMES.map(adapterSwitch), 'APP_ENV', 'NODE_ENV'] as const
const saved: Record<string, string | undefined> = {}

beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k]
  for (const k of ADAPTER_NAMES.map(adapterSwitch)) delete process.env[k]
  for (const f of MOCK_ADAPTER_FLAGS) process.env[f] = '1'
  process.env.APP_ENV = 'dev'
  resetAdapters()
  resetClockProvider()
})

afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete (process.env as Record<string, string | undefined>)[k]
    else (process.env as Record<string, string | undefined>)[k] = saved[k]
  }
  resetAdapters()
  resetClockProvider()
})

describe('the adapter switches', () => {
  it('are the fourteen integrations; MOCK_FLAGS is their aliases plus MOCK_CLOCK (Test tools lists them all)', () => {
    expect(MOCK_ADAPTER_FLAGS).toHaveLength(14)
    expect(ADAPTER_NAMES).toHaveLength(14)
    expect(MOCK_ADAPTER_FLAGS).not.toContain('MOCK_CLOCK')
    expect(MOCK_FLAGS).toEqual([...MOCK_ADAPTER_FLAGS, 'MOCK_CLOCK'])
    expect(Object.keys(mockFlagState())).toEqual([...MOCK_FLAGS])
  })

  it('mockFlagState says which adapters answer from the mock, whatever chose it', () => {
    expect(Object.values(mockFlagState({ APP_ENV: 'dev' })).slice(0, 14).every(Boolean)).toBe(true)
    expect(mockFlagState({ APP_ENV: 'dev', ADAPTER_FX: 'real' }).MOCK_FX).toBe(false)
    expect(mockFlagState({ APP_ENV: 'production', ADAPTER_FX: 'mock' }).MOCK_FX).toBe(false)
  })
})

describe('adapters() on the real date', () => {
  it.each([['0'], [undefined]])('builds with MOCK_CLOCK=%s and the fourteen adapters on', async (value) => {
    if (value === undefined) delete process.env.MOCK_CLOCK
    else process.env.MOCK_CLOCK = value
    const a = await adapters()
    expect(a.payments).toBeDefined()
    expect(a.attestation).toBeDefined()
    expect(unavailableOf(a.payments)).toBeNull()
    expect(mockFlagState().MOCK_CLOCK).toBe(false)
  })

  it('runs the bundle and clock() on the system clock, CLOCK_EPOCH notwithstanding', async () => {
    process.env.MOCK_CLOCK = '0'
    const before = process.env.CLOCK_EPOCH
    process.env.CLOCK_EPOCH = '2026-09-14T09:00:00Z'
    try {
      const a = await adapters()
      expect(clock()).toBeInstanceOf(SystemClock)
      const wall = new SystemClock().now().getTime()
      expect(Math.abs(a.clock.now().getTime() - wall)).toBeLessThan(5_000)
      expect(a.clock.iso()).not.toBe('2026-09-14T09:00:00.000Z')
    } finally {
      if (before === undefined) delete process.env.CLOCK_EPOCH
      else process.env.CLOCK_EPOCH = before
    }
  })

  it('builds with every MOCK_* alias off in dev: the dev default is the mock', async () => {
    process.env.MOCK_CLOCK = '0'
    for (const f of MOCK_ADAPTER_FLAGS) process.env[f] = '0'
    const a = await adapters()
    expect(unavailableOf(a.kyb)).toBeNull()
    expect(mockFlagState().MOCK_KYB).toBe(true)
  })
})

describe('an adapter that cannot answer refuses when CALLED, never at boot', () => {
  it('real with no implementation: AdapterNotBuiltError naming the switch, the rest of the bundle untouched', async () => {
    process.env.MOCK_CLOCK = '0'
    process.env.ADAPTER_FX = 'real'
    // FX has its real implementation since Part 3 · L6 (adapters/real/fx); lift its line for the case under test, so this
    // stays about the stand-in whichever lane's adapter has landed.
    const built = REAL_FACTORIES.FX
    delete REAL_FACTORIES.FX
    try {
      const a = await adapters()
      expect(unavailableOf(a.fx)).toBeInstanceOf(AdapterNotBuiltError)
      const err = await a.fx.rate('USD', 'TRY', '2026-09-14').catch((e: unknown) => e)
      expect(err).toBeInstanceOf(AdapterNotBuiltError)
      expect(err).toMatchObject({ code: 'adapter_not_built', adapter: 'ADAPTER_FX', reason: 'not_built', mode: 'real' })
      expect(unavailableOf(a.kyb)).toBeNull()
    } finally {
      if (built) REAL_FACTORIES.FX = built
    }
  })

  it('FX real is the rate-of-record reader (adapters/real/fx), built lazily', async () => {
    process.env.MOCK_CLOCK = '0'
    process.env.ADAPTER_FX = 'real'
    const a = await adapters()
    expect(unavailableOf(a.fx)).toBeNull()
    expect(a.fx.rate).toBeTypeOf('function')
  })

  it('a real payments v2 is the one payments interface: the retired v1 (`paymentsV1`) is gone from the bundle (lane L3a)', async () => {
    process.env.MOCK_CLOCK = '0'
    process.env.ADAPTER_PAYMENTS = 'real'
    const v2 = { collect: async () => 'v2 collect' }
    const built = REAL_FACTORIES.PAYMENTS
    REAL_FACTORIES.PAYMENTS = { real: async () => v2 }
    try {
      const a = await adapters()
      expect(a.payments).toBe(v2 as never)
      expect('paymentsV1' in a).toBe(false)
    } finally {
      if (built) REAL_FACTORIES.PAYMENTS = built
      else delete REAL_FACTORIES.PAYMENTS
    }
  })

  it('a staging boot with a switch missing: AdapterSwitchError switch_missing; MOCK_* is ignored there', async () => {
    process.env.MOCK_CLOCK = '0'
    process.env.APP_ENV = 'staging'
    for (const n of ADAPTER_NAMES) process.env[adapterSwitch(n)] = 'mock'
    delete process.env.ADAPTER_PAYMENTS
    const a = await adapters()
    const err = await a.payments.collect({} as never).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AdapterSwitchError)
    expect(err).toMatchObject({ reason: 'switch_missing', adapter: 'ADAPTER_PAYMENTS' })
    expect(unavailableOf(a.payments)).toBeInstanceOf(AdapterSwitchError)
    expect(unavailableOf(a.kyb)).toBeNull()
  })

  it('production refuses a mock at call time (no mock schema there)', async () => {
    process.env.MOCK_CLOCK = '0'
    process.env.APP_ENV = 'production'
    for (const n of ADAPTER_NAMES) process.env[adapterSwitch(n)] = 'mock'
    const a = await adapters()
    expect(unavailableOf(a.blobs)).toMatchObject({ reason: 'mock_in_production' })
    // A nested member refuses too, with the same error, and the stand-in is never thenable.
    await expect((a.connectors as unknown as Record<string, { probeScopes: () => Promise<void> }>).anthropic!.probeScopes()).rejects.toThrow(AdapterSwitchError)
    expect((a.secrets as unknown as { then?: unknown }).then).toBeUndefined()
  })

  it('the stand-in rejects with the error it carries on every path (negative control)', async () => {
    const e = new AdapterUnavailableError('ADAPTER_X', 'switch_invalid')
    const s = refusingAdapter<{ a: { b: (x: number) => Promise<number> } }>(e)
    await expect(s.a.b(1)).rejects.toBe(e)
    expect(unavailableOf(s)).toBe(e)
    expect(unavailableOf({ ok: true })).toBeNull()
  })
})
