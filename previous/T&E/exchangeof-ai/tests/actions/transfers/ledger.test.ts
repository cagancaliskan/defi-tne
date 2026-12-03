/* lib/ledger — the posting rules, without a database (05 §4.4; Invariant 2). The deferred
   balance trigger and the idempotent insert are exercised against Postgres in
   tests/db/transfers.test.ts; here the shapes are pinned. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

// No database in the unit config: the modules under test import the query layer, whose
// client opens a pool at import. The functions exercised here never touch it.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
import { assertBalanced, fxCross, LedgerError, type Posting } from '@/lib/ledger'
import { collectPosting, entryKey, entryKindOf, LEDGER_ENTRY_KIND, payoutPosting } from '@/lib/ledger/rules'
import { dec } from '@/domain/decimal'

const S = {
  settlementId: '00000000-0000-0000-0000-00000000000a',
  sliceId: '00000000-0000-0000-0000-00000000000b',
  payerTenantId: '00000000-0000-0000-0000-0000000000b1',
  payeeTenantId: '00000000-0000-0000-0000-0000000000a1',
  transferAmount: '6000.000000',
  currency: 'USD',
}

describe('posting rules for a transfer', () => {
  it('collect and payout each balance, and together leave the payee and clearing at zero', () => {
    const c = collectPosting(S)
    const p = payoutPosting(S)
    expect(assertBalanced(c).debits.toString()).toBe('6000')
    expect(assertBalanced(p).credits.toString()).toBe('6000')
    const net = new Map<string, ReturnType<typeof dec>>()
    for (const e of [c, p]) {
      for (const l of e.lines) {
        const k = `${l.account.type}:${l.account.tenantId}`
        net.set(k, (net.get(k) ?? dec(0)).plus(dec(l.debit ?? '0')).minus(dec(l.credit ?? '0')))
      }
    }
    for (const v of net.values()) expect(v.isZero()).toBe(true)
  })

  it('moves the absolute amount when the transfer price is negative (the seller pays to exit)', () => {
    const c = collectPosting({ ...S, transferAmount: '-500.000000' })
    expect(c.lines[0].debit?.toString()).toBe('500')
  })

  it('never carries a fee line — the fee is invoiced separately (20 §6)', () => {
    for (const e of [collectPosting(S), payoutPosting(S)]) {
      expect(e.lines.some((l) => l.account.type === 'fee_receivable')).toBe(false)
    }
  })

  it('keys every entry by the settlement, so a retried step posts once', () => {
    expect(collectPosting(S).idempotencyKey).toBe(`collect:${S.settlementId}`)
    expect(payoutPosting(S).idempotencyKey).toBe(`payout:${S.settlementId}`)
    // entryKey writes the same strings the ledger already holds: no stored key changes.
    expect(entryKey('collect', S.settlementId)).toBe(collectPosting(S).idempotencyKey)
    expect(entryKey('payout', S.settlementId)).toBe(payoutPosting(S).idempotencyKey)
  })
})

describe('entryKindOf: the kind a writer named, read back (debt #39)', () => {
  it('round-trips every kind through the key its writer posts', () => {
    expect(entryKindOf(collectPosting(S).idempotencyKey)).toBe('collect')
    expect(entryKindOf(payoutPosting(S).idempotencyKey)).toBe('payout')
    expect(LEDGER_ENTRY_KIND.every((k) => entryKindOf(entryKey(k, S.settlementId)) === k)).toBe(true)
  })

  it('names no kind for any other shape: never guessed', () => {
    const [out, into] = fxCross({
      idempotencyKey: 'fx:1',
      description: 'USD to TRY',
      from: { account: { tenantId: null, counterpartyTenantId: null, currency: 'USD', type: 'processor_clearing' }, amount: '100' },
      to: { account: { tenantId: 'x', counterpartyTenantId: null, currency: 'TRY', type: 'seller_payable' }, amount: '4343.29' },
    })
    for (const key of [
      out.idempotencyKey,
      into.idempotencyKey,
      'fx:1:out',
      'fx:1:in',
      'k',
      'dupe',
      'perimeter-seller',
      `collect:${S.settlementId}:out`,
      'collect:not-a-uuid',
      `hold:${S.settlementId}`,
      `release:${S.settlementId}`,
      `Collect:${S.settlementId}`,
      '',
    ]) {
      expect(entryKindOf(key), key).toBeNull()
    }
  })
})

describe('the entry glosses exist in both locales (debt #39)', () => {
  const msg = (locale: 'en' | 'tr', ns: string) => JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, `${ns}.json`), 'utf8'))
  // settlement.ts `RefundReason`: the four exits that refund, each a slice-state code.
  const REFUND_REASONS = ['expired', 'refused', 'failed_execution', 'withdrawn'] as const

  for (const locale of ['en', 'tr'] as const) {
    it(`${locale}: every entry kind, the refund template and every refund reason has its words`, () => {
      const transfers = msg(locale, 'transfers')
      const states = msg(locale, 'states')
      for (const k of LEDGER_ENTRY_KIND) expect(typeof transfers.entryKind?.[k], `transfers.entryKind.${k}`).toBe('string')
      expect(transfers.settlementsPage?.refundBecause).toContain('{reason}')
      for (const r of REFUND_REASONS) expect(typeof states.slice?.[r], `states.slice.${r}`).toBe('string')
    })
  }
})

describe('assertBalanced', () => {
  const acct = (type: 'seller_payable' | 'processor_clearing', currency = 'USD') => ({ tenantId: null, counterpartyTenantId: null, currency, type })
  const base = (lines: Posting['lines']): Posting => ({ idempotencyKey: 'k', currency: 'USD', description: 'd', lines })

  it('refuses an unbalanced entry', () => {
    expect(() => assertBalanced(base([{ account: acct('processor_clearing'), debit: '10' }, { account: acct('seller_payable'), credit: '9.99' }]))).toThrow(LedgerError)
  })
  it('refuses a mixed-currency entry', () => {
    expect(() => assertBalanced(base([{ account: acct('processor_clearing'), debit: '10' }, { account: acct('seller_payable', 'TRY'), credit: '10' }]))).toThrow(/one currency per entry/)
  })
  it('refuses a line that is both or neither', () => {
    expect(() => assertBalanced(base([{ account: acct('processor_clearing'), debit: '10', credit: '10' }, { account: acct('seller_payable'), credit: '0' }]))).toThrow(/exactly one of debit or credit/)
  })
  it('refuses a single-line entry', () => {
    expect(() => assertBalanced(base([{ account: acct('processor_clearing'), debit: '10' }]))).toThrow(/fewer than two lines/)
  })
})

describe('fxCross', () => {
  it('is two single-currency entries, each balanced against the fx account', () => {
    const [out, into] = fxCross({
      idempotencyKey: 'fx:1',
      description: 'USD to TRY',
      from: { account: { tenantId: null, counterpartyTenantId: null, currency: 'USD', type: 'processor_clearing' }, amount: '100' },
      to: { account: { tenantId: 'x', counterpartyTenantId: null, currency: 'TRY', type: 'seller_payable' }, amount: '4343.29' },
    })
    expect(out.currency).toBe('USD')
    expect(into.currency).toBe('TRY')
    assertBalanced(out)
    assertBalanced(into)
    expect(out.lines.some((l) => l.account.type === 'fx')).toBe(true)
    expect(into.lines.some((l) => l.account.type === 'fx')).toBe(true)
  })
})
