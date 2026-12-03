/* SECURITY-R2 SEC2-005 — a settled price is signed by both sides or not at all, and the side with
   nobody is named BEFORE any money moves (lib/actions/transfers/core/settlement.ts). The database
   tests (tests/db/transfers-integrity.test.ts, "SEC2-005") drive it end to end; this pins the two
   pure pieces and the one ordering a later edit could quietly undo: the signer check sits before
   the processor is asked to pay. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

// No database in the unit config: settlement.ts imports the query layer, whose client opens a
// pool at import. The functions exercised here never touch it.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
import type { Signer } from '@/adapters/types'
import { namesBothSides, requireBothSides } from '@/lib/actions/transfers/core/settlement'

const seller: Signer = { userId: 's', name: 'Seller', email: 's@example.test', role: 'signer' }
const buyer: Signer = { userId: 'b', name: 'Buyer', email: 'b@example.test', role: 'countersigner' }

const refusal = (f: () => void): string | null => {
  try {
    f()
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'thrown'
  }
}

describe('a settled price names one signer per side (SEC2-005)', () => {
  it('both sides named: nothing refused', () => {
    expect(namesBothSides([seller, buyer])).toBe(true)
    expect(refusal(() => requireBothSides([seller, buyer]))).toBeNull()
  })

  it('the side with nobody is refused by name — the seller first', () => {
    expect(namesBothSides([seller])).toBe(false)
    expect(refusal(() => requireBothSides([seller]))).toBe('buyer_signer_missing')
    expect(refusal(() => requireBothSides([buyer]))).toBe('seller_signer_missing')
    expect(refusal(() => requireBothSides([]))).toBe('seller_signer_missing')
  })

  it('settle names both signers before the payout block — no refusal can follow the money', () => {
    const src = readFileSync(join(process.cwd(), 'lib/actions/transfers/core/settlement.ts'), 'utf8')
    const body = src.slice(src.indexOf('export async function settle('), src.indexOf('export function namesBothSides('))
    const check = body.indexOf('requireBothSides(await signersFor(tx, s))')
    expect(check, 'settle asks for both signers').toBeGreaterThan(-1)
    // Round 4 · Part 3 (deviation 4): the release is an intent written in settle()'s transaction and asked after it.
    expect(body.indexOf("kind: 'release'"), 'settle writes the release intent').toBeGreaterThan(-1)
    expect(check).toBeLessThan(body.indexOf("kind: 'release'"))
    expect(check).toBeLessThan(body.indexOf("state = 'paid_out'"))
  })
})
