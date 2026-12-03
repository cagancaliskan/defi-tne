/* One refusal catalogue (lib/actions/lifecycle/types.ts REASON_RULES): every code the
   guards, the database and the operations can produce resolves to a corpus rule AND to a
   sentence in both locales — a refusal can never render as "something went wrong". */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

// No database in the unit config: the modules under test import the query layer, whose
// client opens a pool at import. The functions exercised here never touch it.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
import { GUARD_REASON } from '@/lib/actions/lifecycle/guards'
import { corpusRule, reasonOf, REASON_RULES, transitionAuditAction } from '@/lib/actions/lifecycle/types'
import { REJECTED_REASON_CODES } from '@/domain/lifecycle'

const root = process.cwd()
const en = JSON.parse(readFileSync(join(root, 'messages/en/transfers.json'), 'utf8')) as { reason: Record<string, string> }
const tr = JSON.parse(readFileSync(join(root, 'messages/tr/transfers.json'), 'utf8')) as { reason: Record<string, string> }

/** Codes raised by `market.refuse()` in the market migrations. */
function dbCodes(): string[] {
  const files = ['db/migrations/0007_market.sql', 'db/migrations/0601_transfers.sql', 'db/migrations/0602_transfers_slice_trigger.sql',
    // Appended by W2-L8 (J28): the buyer's confirmation.
    'db/migrations/0606_buyer_confirmation.sql']
  const out = new Set<string>()
  for (const f of files) {
    for (const m of readFileSync(join(root, f), 'utf8').matchAll(/market\.refuse\('([a-z0-9_]+)'/g)) out.add(m[1])
  }
  return [...out]
}

/** Codes thrown by the operations (`new TransferRefusal('<code>'`). */
function operationCodes(): string[] {
  const dir = join(root, 'lib/actions/transfers')
  const files = ['core/match.ts', 'core/consent.ts', 'core/execution.ts', 'core/settlement.ts', 'core/evidence.ts', 'core/exits.ts', 'core/fees.ts', 'core/common.ts', 'actor.ts',
    // Appended by W2-L8 (J28): the buyer's confirmation.
    'core/buyer-confirmation.ts']
  const out = new Set<string>()
  for (const f of files) {
    for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/TransferRefusal\('([a-z0-9_]+)'/g)) out.add(m[1])
  }
  return [...out]
}

describe('the refusal catalogue', () => {
  it('every guard condition maps to a catalogued code', () => {
    for (const code of Object.values(GUARD_REASON)) expect(REASON_RULES, code).toHaveProperty(code)
  })

  it('every operation refusal is catalogued', () => {
    for (const code of operationCodes()) expect(REASON_RULES, code).toHaveProperty(code)
  })

  it('every slice/listing refusal the market triggers raise is catalogued (listability codes are P5-C’s)', () => {
    const sellerSide = new Set(['listing_exceeds_attested', 'commitment_not_owned', 'promotional_not_listable', 'party_not_customer'])
    for (const code of dbCodes()) {
      if (sellerSide.has(code)) continue
      expect(REASON_RULES, code).toHaveProperty(code)
    }
  })

  it('every catalogued code has a sentence in both locales, and the keys agree', () => {
    for (const code of Object.keys(REASON_RULES)) {
      expect(en.reason[code], `en ${code}`).toBeTruthy()
      expect(tr.reason[code], `tr ${code}`).toBeTruthy()
    }
    expect(Object.keys(en.reason).sort()).toEqual(Object.keys(tr.reason).sort())
  })

  it('every rejection reason code a listing may carry is catalogued', () => {
    for (const code of REJECTED_REASON_CODES) expect(REASON_RULES, code).toHaveProperty(code)
  })

  it('an unknown code still returns a rule, never an empty string', () => {
    expect(corpusRule('not_a_code')).toMatch(/integrity\.md/)
  })

  it('names the audit action for a move', () => {
    expect(transitionAuditAction('slice', 'consented')).toBe('slice.transition.consented')
  })
})

describe('reasonOf — a database refusal in the same shape as a TypeScript one', () => {
  it('reads market.refuse()’s DETAIL', () => {
    expect(reasonOf({ code: '23514', detail: 'reason=halt_open', message: 'halt_open — a halt covering this payout is open' })?.code).toBe('halt_open')
  })
  it('reads a named CHECK constraint', () => {
    expect(reasonOf({ code: '23514', constraint_name: 'settlement_payout_within_28_days', message: 'new row violates check constraint' })?.code).toBe('payout_past_deadline')
  })
  it('reads the older "code: message" RAISE', () => {
    expect(reasonOf({ code: '23514', message: 'authority_not_on_register: consent must be signed by an ACTIVE consent authority' })?.code).toBe('authority_not_on_register')
  })
  it('unwraps the driver error Drizzle keeps as `cause`', () => {
    expect(reasonOf({ message: 'Failed query: update market.slice …', cause: { code: '23514', detail: 'reason=no_exit_after_executed', message: 'x' } })?.code).toBe('no_exit_after_executed')
  })
  it('leaves a real error alone', () => {
    expect(reasonOf({ code: '08006', message: 'connection failure' })).toBeNull()
    expect(reasonOf(new Error('boom'))).toBeNull()
  })
})
