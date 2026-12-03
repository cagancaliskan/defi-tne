/* ADR-01 · the two state machines. `domain/lifecycle/transitions.ts` is the single source;
   `market.listing_transition` and `market.slice_transition` are its seed in the database,
   and the BEFORE UPDATE OF state triggers read the seed. This file asserts three things:
   the two agree row for row, every illegal move is refused, and nothing leaves `executed`. */
import { describe, expect, it } from 'vitest'
import matrix from '../../domain/lifecycle/matrix.json'
import { testDatabase } from '../helpers/db'
import {
  makeCommitment,
  makeInstrumentRule,
  makeListing,
  makeSlice,
  makeTenant,
} from '../helpers/factories'

const db = testDatabase('transitions')

const LISTING_STATES = ['intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed', 'rejected', 'withdrawn', 'expired'] as const
const SLICE_STATES = ['matched', 'consent_requested', 'consented', 'executed', 'settled', 'printed', 'withdrawn', 'expired', 'refused', 'failed_execution', 'refunded'] as const

describe('matrix parity with domain/lifecycle', () => {
  it('seeds market.listing_transition exactly as LISTING_TRANSITIONS', async () => {
    const rows = await db.migrator<{ from_state: string; to_state: string; exit_kind: string; guard_name: string }[]>`
      SELECT from_state::text, to_state::text, exit_kind, guard_name FROM market.listing_transition ORDER BY from_state, to_state
    `
    const db_ = rows.map((r) => `${r.from_state}->${r.to_state}:${r.exit_kind}:${r.guard_name}`).sort()
    const ts = matrix.listing.map((r) => `${r.from}->${r.to}:${r.kind}:${r.guard}`).sort()
    expect(db_).toEqual(ts)
  })

  it('seeds market.slice_transition exactly as SLICE_TRANSITIONS', async () => {
    const rows = await db.migrator<{ from_state: string; to_state: string; exit_kind: string; guard_name: string }[]>`
      SELECT from_state::text, to_state::text, exit_kind, guard_name FROM market.slice_transition ORDER BY from_state, to_state
    `
    const db_ = rows.map((r) => `${r.from_state}->${r.to_state}:${r.exit_kind}:${r.guard_name}`).sort()
    const ts = matrix.slice.map((r) => `${r.from}->${r.to}:${r.kind}:${r.guard}`).sort()
    expect(db_).toEqual(ts)
  })

  it('has no EXIT leaving executed, settled or printed — by omission, not by exception', async () => {
    const rows = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM market.slice_transition
       WHERE from_state IN ('executed', 'settled', 'printed') AND exit_kind = 'exit'
    `
    expect(rows[0].n).toBe(0)
    // The only moves out of those three are forward along the happy chain.
    const fwd = await db.migrator<{ from_state: string; to_state: string }[]>`
      SELECT from_state::text, to_state::text FROM market.slice_transition
       WHERE from_state IN ('executed', 'settled', 'printed') ORDER BY from_state
    `
    expect(fwd).toEqual([
      { from_state: 'executed', to_state: 'settled' },
      { from_state: 'settled', to_state: 'printed' },
    ])
  })
})

async function listingAt(state: string) {
  const s = await makeTenant(db, { kybTier: 'T2' })
  const c = await makeCommitment(db, s.id)
  const r = await makeInstrumentRule(db)
  const id = await makeListing(db, s.id, c, r, { state })
  return { sellerId: s.id, id }
}

describe('the listing trigger refuses everything not in the matrix', () => {
  const legal = new Set(matrix.listing.map((r) => `${r.from}->${r.to}`))

  it.each(LISTING_STATES)('from %s', async (from) => {
    for (const to of LISTING_STATES) {
      if (from === to) continue
      if (legal.has(`${from}->${to}`)) continue
      const { id } = await listingAt(from)
      await expect(
        db.migrator`UPDATE market.listing SET state = ${to}::market.listing_state WHERE id = ${id}`,
        `${from} -> ${to} should be refused`,
      ).rejects.toThrow(/transition_not_in_matrix|terminal_state/)
    }
  })
})

describe('the slice trigger refuses everything not in the matrix', () => {
  const legal = new Set(matrix.slice.map((r) => `${r.from}->${r.to}`))

  async function sliceAt(state: string) {
    const s = await makeTenant(db, { kybTier: 'T2' })
    const b = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r, { state: 'listed' })
    return makeSlice(db, l, s.id, b.id, { state })
  }

  it.each(SLICE_STATES)('from %s', async (from) => {
    for (const to of SLICE_STATES) {
      if (from === to) continue
      if (legal.has(`${from}->${to}`)) continue
      const id = await sliceAt(from)
      await expect(
        db.migrator`UPDATE market.slice SET state = ${to}::market.slice_state WHERE id = ${id}`,
        `${from} -> ${to} should be refused`,
      ).rejects.toThrow(/transition_not_in_matrix|terminal_state|no_exit_after_executed/)
    }
  })

  it('names the rule when a settled slice is asked to withdraw', async () => {
    const id = await sliceAt('settled')
    await expect(db.migrator`UPDATE market.slice SET state = 'withdrawn' WHERE id = ${id}`).rejects.toThrow(
      /no_exit_after_executed/,
    )
  })
})

describe('guards refuse with a reason code, and stamp the state on success', () => {
  it('refuses intake -> attested without a fresh attestation poll', async () => {
    const { id } = await listingAt('intake')
    await expect(db.migrator`UPDATE market.listing SET state = 'attested' WHERE id = ${id}`).rejects.toThrow(
      /attestation_stale/,
    )
  })

  it('accepts intake -> attested with one, stamps attested_at and writes a state event', async () => {
    const { id } = await listingAt('intake')
    await db.migrator`
      INSERT INTO market.attestation_poll (listing_id, strength, remaining_units, result)
      VALUES (${id}, 'strong', 1000, 'ok')
    `
    await db.migrator`UPDATE market.listing SET state = 'attested' WHERE id = ${id}`
    const [row] = await db.migrator<{ state: string; attested_at: Date | null }[]>`
      SELECT state::text, attested_at FROM market.listing WHERE id = ${id}
    `
    expect(row.state).toBe('attested')
    expect(row.attested_at).not.toBeNull()
    const events = await db.migrator<{ from_state: string; to_state: string; guard_results: unknown }[]>`
      SELECT from_state::text, to_state::text, guard_results FROM market.listing_state_event WHERE listing_id = ${id}
    `
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ from_state: 'intake', to_state: 'attested' })
  })

  it('refuses a rejection whose reason is not one of the documented codes', async () => {
    const { id } = await listingAt('intake')
    await expect(
      db.migrator`UPDATE market.listing SET state = 'rejected', exit_reason = 'because' WHERE id = ${id}`,
    ).rejects.toThrow(/rejection_reason_unknown/)
  })

  it('refuses attested -> kyb_cleared without an active trusted payout account', async () => {
    const { id } = await listingAt('attested')
    await expect(db.migrator`UPDATE market.listing SET state = 'kyb_cleared' WHERE id = ${id}`).rejects.toThrow(
      /no_trusted_payout_account/,
    )
  })

  it('refuses consent_precheck -> listed on a red screen', async () => {
    const s = await makeTenant(db, { kybTier: 'T2' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const id = await makeListing(db, s.id, c, r, { state: 'consent_precheck', screenBand: 'red' })
    await expect(db.migrator`UPDATE market.listing SET state = 'listed' WHERE id = ${id}`).rejects.toThrow(
      /stolen_inventory_red/,
    )
  })

  it('refuses consent_precheck -> listed on an empty corridor (no override in v0, ADR-18)', async () => {
    const s = await makeTenant(db, { kybTier: 'T2' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const id = await makeListing(db, s.id, c, r, { state: 'consent_precheck', corridorStatus: 'empty' })
    await expect(db.migrator`UPDATE market.listing SET state = 'listed' WHERE id = ${id}`).rejects.toThrow(
      /corridor_empty/,
    )
  })
})

describe('the slice cap and Mode 1 (08 §2.3, ADR-01)', () => {
  it('allows exactly one slice on an indivisible listing', async () => {
    const s = await makeTenant(db, { kybTier: 'T2' })
    const b1 = await makeTenant(db, { kybTier: 'T1' })
    const b2 = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r, { state: 'listed', units: '100.000000' })
    await makeSlice(db, l, s.id, b1.id, { units: '40.000000' })
    await expect(makeSlice(db, l, s.id, b2.id, { units: '40.000000' })).rejects.toThrow(/mode_one_slice_only/)
  })

  it('refuses reserving more units than the listing carries', async () => {
    const s = await makeTenant(db, { kybTier: 'T2' })
    const b = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r, { state: 'listed', units: '100.000000', divisible: true })
    await makeSlice(db, l, s.id, b.id, { units: '80.000000' })
    await expect(makeSlice(db, l, s.id, b.id, { units: '30.000000' })).rejects.toThrow(/over_reserved/)
  })

  it('decrements units_available at match and restores it on release', async () => {
    const s = await makeTenant(db, { kybTier: 'T2' })
    const b = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r, { state: 'listed', units: '100.000000', divisible: true })
    const sl = await makeSlice(db, l, s.id, b.id, { units: '30.000000' })
    let [row] = await db.migrator<{ units_available: string }[]>`SELECT units_available FROM market.listing WHERE id = ${l}`
    expect(Number(row.units_available)).toBe(70)
    await db.migrator`UPDATE market.slice SET released_at = ops.now() WHERE id = ${sl}`
    ;[row] = await db.migrator<{ units_available: string }[]>`SELECT units_available FROM market.listing WHERE id = ${l}`
    expect(Number(row.units_available)).toBe(100)
  })

  it('refuses a seller buying its own slice', async () => {
    const s = await makeTenant(db, { kybTier: 'T2' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r, { state: 'listed' })
    await expect(makeSlice(db, l, s.id, s.id)).rejects.toThrow(/self_match/)
  })
})
