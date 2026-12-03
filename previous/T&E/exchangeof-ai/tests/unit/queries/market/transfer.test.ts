/* resolveTransfer — the id behind `?sheet=transfer&id=` (plan v4.1 §1.1, 22 Sep 2026).

   Two properties, both provable without a database:

   1. NOTHING UNVALIDATED REACHES `::uuid`. A malformed id returns null WITHOUT a query — the
      `tx` here throws on any use, so a single statement would fail the test. A bad cast
      (22P02) would abort the reader's whole transaction, and a pasted `?id=` is input.
   2. THE WALK: slice → listing → the reader's slices under that listing id, canonicalising a
      single child to the slice and answering a parent for several. The statements run in
      that order, each only when the one before found nothing — a scripted `tx` replays the
      answers RLS would give and records how many statements ran.

   What RLS returns for which seat is proved against the real policies in
   tests/db/market-sheets.test.ts. */
import { describe, expect, it, vi } from 'vitest'

import type { Tx } from '@/lib/db/withSession'

/* W2-L8 put the buyer's confirmation beside the transfer read (lib/queries/market/transfer.ts →
   buyer-confirmation.ts → lib/queries/auth/authority.ts → lib/queries/auth/sql.ts), and the
   database client opens its pool at import. This file proves the id walk with a scripted `tx`,
   so the client is stubbed rather than configured (W2 closing gate). */
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('no database') },
  authSql: () => { throw new Error('no database') },
  migratorSql: () => { throw new Error('no database') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

const { resolveTransfer, slicesUnder } = await import('@/lib/queries/market/transfer')

const ID = '4f6c1d2e-8a9b-4c3d-9e1f-0a1b2c3d4e5f'
const CHILD_A = '0b0c0d0e-1111-4222-8333-444455556666'
const CHILD_B = '0b0c0d0e-7777-4888-9999-aaaabbbbcccc'

/** A transaction that fails the test the moment anything tries to use it. */
const throwing = new Proxy(
  {},
  {
    get() {
      throw new Error('resolveTransfer touched the database for an id it should have refused')
    },
  },
) as Tx

/** A transaction that answers each statement from a script, in order, and counts them. */
function scripted(answers: unknown[][]): { tx: Tx; ran: () => number } {
  let i = 0
  const tx = {
    execute: async () => {
      if (i >= answers.length) throw new Error(`statement ${i + 1} was not expected`)
      return answers[i++]
    },
  } as unknown as Tx
  return { tx, ran: () => i }
}

describe('resolveTransfer refuses a malformed id before any query', () => {
  const bad: [string, unknown][] = [
    ['a non-uuid string', 'not-a-uuid'],
    ['an array (a repeated query parameter)', ['a', 'b']],
    ['an array holding a valid uuid', [ID]],
    ['the empty string', ''],
    ['undefined', undefined],
    ['null', null],
    ['a number', 42],
    ['an object', { id: ID }],
    ['a uuid with SQL after it', `${ID}'; drop table market.slice; --`],
    ['a uuid with whitespace', ` ${ID} `],
  ]
  for (const [what, id] of bad) {
    it(`${what} → null, no statement`, async () => {
      await expect(resolveTransfer(throwing, id)).resolves.toBeNull()
    })
  }

  it('slicesUnder refuses the same way', async () => {
    await expect(slicesUnder(throwing, 'not-a-uuid')).resolves.toEqual([])
    await expect(slicesUnder(throwing, undefined)).resolves.toEqual([])
  })
})

describe('resolveTransfer walks slice → listing → the reader’s own slices', () => {
  it('a slice the reader is party to answers at the first statement', async () => {
    const s = scripted([[{ id: ID, state: 'consented' }]])
    await expect(resolveTransfer(s.tx, ID)).resolves.toEqual({ kind: 'slice', id: ID, state: 'consented', stateOf: 'slice' })
    expect(s.ran()).toBe(1)
  })

  it('the seller’s own listing answers at the second', async () => {
    const s = scripted([[], [{ id: ID, state: 'listed' }]])
    await expect(resolveTransfer(s.tx, ID)).resolves.toEqual({ kind: 'listing', id: ID, state: 'listed', stateOf: 'listing' })
    expect(s.ran()).toBe(2)
  })

  it('a buyer holding ONE slice of an unreadable listing is canonicalised to that slice', async () => {
    const s = scripted([[], [], [{ id: CHILD_A, state: 'matched', units: '50.000000', matched_at: '2026-09-14T09:00:00.000Z' }]])
    await expect(resolveTransfer(s.tx, ID)).resolves.toEqual({ kind: 'slice', id: CHILD_A, state: 'matched', stateOf: 'slice' })
    expect(s.ran()).toBe(3)
  })

  it('a buyer holding SEVERAL slices gets the parent, stated at its newest slice', async () => {
    const s = scripted([
      [],
      [],
      [
        { id: CHILD_A, state: 'settled', units: '50.000000', matched_at: '2026-09-10T09:00:00.000Z' },
        { id: CHILD_B, state: 'matched', units: '25.000000', matched_at: '2026-09-14T09:00:00.000Z' },
      ],
    ])
    await expect(resolveTransfer(s.tx, ID)).resolves.toEqual({ kind: 'listing', id: ID, state: 'matched', stateOf: 'slice' })
  })

  it('nothing visible anywhere → null (not visible and does not exist are one answer)', async () => {
    const s = scripted([[], [], []])
    await expect(resolveTransfer(s.tx, ID)).resolves.toBeNull()
    expect(s.ran()).toBe(3)
  })

  it('slicesUnder leaves units as a decimal STRING (rule 3)', async () => {
    const s = scripted([[{ id: CHILD_A, state: 'matched', units: '50.000000', matched_at: '2026-09-14T09:00:00.000Z' }]])
    const [row] = await slicesUnder(s.tx, ID)
    expect(row).toEqual({ id: CHILD_A, state: 'matched', units: '50.000000', matchedAt: '2026-09-14T09:00:00.000Z' })
    expect(typeof row.units).toBe('string')
  })
})
