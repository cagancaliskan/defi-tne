/* The ledger. 05 §4.4, Invariant 22, Invariant 15; plan ADR-04.

   Six rules from 05 §4.4, and where each one is held:

     1. BALANCED — every entry's debits equal its credits. `assertBalanced` refuses before a
        line is written (so the caller gets a reason code, not a COMMIT failure), and the
        `journal_balanced` DEFERRABLE INITIALLY DEFERRED constraint trigger (0010) refuses
        at COMMIT whatever this file thinks.
     2. INSERT-ONLY — no UPDATE or DELETE exists here, and 0012 revokes both from every
        runtime role. A correction is a new entry.
     3. REVERSING ENTRIES — `reverseJournal` writes the mirror image of an entry and points
        `reverses_entry_id` at it. A refund is a reversal of the collection (20 §3 exits).
     4. ONE CURRENCY PER ENTRY — every line carries the entry's currency and every account
        is single-currency; 0010's `journal_line_currency` trigger refuses a mixed line.
     5. THE FX ACCOUNT — money that changes currency does so through two entries, one per
        currency, each balanced against the `fx` account (`fxCross`). Never one entry with
        two currencies.
     6. IDEMPOTENT — `journal_entry.idempotency_key` is UNIQUE; posting the same key twice
        returns the first entry and writes nothing (a retried settlement posts once).

   T&E never holds funds (Invariant 1), and the accounts say so: the processor holds the
   money (`processor_clearing`), the payee is owed it (`seller_payable`), and the fee is
   invoiced separately and never passes through these accounts at all (20 §6 — never
   netted, never a spread). Money is `Decimal`, always. */
import { Decimal, ZERO, dec, type DecimalLike } from '@/domain/decimal'
import { one, raw, rows, type Tx } from '@/lib/queries/transfers/sql'

export const ACCOUNT_TYPES = [
  'buyer_receivable',
  'seller_payable',
  'fee_receivable',
  'processor_clearing',
  'fx',
  'refund_payable',
] as const
export type AccountType = (typeof ACCOUNT_TYPES)[number]

export interface AccountKey {
  /** The tenant the account belongs to; null for a platform account (processor clearing, fx). */
  tenantId: string | null
  counterpartyTenantId: string | null
  currency: string
  type: AccountType
}

export interface PostingLine {
  account: AccountKey
  debit?: DecimalLike
  credit?: DecimalLike
  memo?: string
}

export interface Posting {
  idempotencyKey: string
  currency: string
  description: string
  externalRef?: string
  reversesEntryId?: string
  lines: PostingLine[]
}

export class LedgerError extends Error {
  readonly code: 'ledger_unbalanced' | 'ledger_currency_mixed' | 'ledger_line_invalid' | 'ledger_entry_unknown'
  constructor(code: LedgerError['code'], message: string) {
    super(message)
    this.name = 'LedgerError'
    this.code = code
  }
}

const SIX_DP = 6

function amount(v: DecimalLike | undefined): Decimal {
  return v === undefined ? ZERO : dec(v).toDP(SIX_DP, Decimal.ROUND_HALF_EVEN)
}

/** Rules 1 and 4, checked before anything is written. Pure — the unit tests call it. */
export function assertBalanced(p: Posting): { debits: Decimal; credits: Decimal } {
  if (p.lines.length < 2) throw new LedgerError('ledger_line_invalid', `entry ${p.idempotencyKey} has fewer than two lines`)
  let debits = ZERO
  let credits = ZERO
  for (const line of p.lines) {
    const d = amount(line.debit)
    const c = amount(line.credit)
    if (d.isNegative() || c.isNegative()) {
      throw new LedgerError('ledger_line_invalid', `a line is a debit or a credit, never negative (${p.idempotencyKey})`)
    }
    if (d.gt(0) === c.gt(0)) {
      throw new LedgerError('ledger_line_invalid', `a line is exactly one of debit or credit (${p.idempotencyKey})`)
    }
    if (line.account.currency !== p.currency) {
      throw new LedgerError('ledger_currency_mixed', `line in ${line.account.currency} on an entry in ${p.currency} — one currency per entry (05 §4.4)`)
    }
    debits = debits.plus(d)
    credits = credits.plus(c)
  }
  if (!debits.eq(credits)) {
    throw new LedgerError('ledger_unbalanced', `entry ${p.idempotencyKey}: debits ${debits.toDP(SIX_DP).toString()} ≠ credits ${credits.toDP(SIX_DP).toString()} (05 §4.4)`)
  }
  return { debits, credits }
}

/** The account for a key, created on first use. (tenant, counterparty, currency, type) is
 *  unique in 0010, so two settlements racing for one account converge on one row. */
export async function ensureAccount(tx: Tx, key: AccountKey): Promise<string> {
  await rows(
    tx,
    raw`insert into ledger.account (tenant_id, counterparty_tenant_id, currency, account_type)
        values (${key.tenantId}::uuid, ${key.counterpartyTenantId}::uuid, ${key.currency}, ${key.type}::ledger.account_type)
        on conflict do nothing`,
  )
  const found = await one<{ id: string }>(
    tx,
    raw`select id from ledger.account
         where coalesce(tenant_id, core.zero_uuid()) = coalesce(${key.tenantId}::uuid, core.zero_uuid())
           and coalesce(counterparty_tenant_id, core.zero_uuid()) = coalesce(${key.counterpartyTenantId}::uuid, core.zero_uuid())
           and currency = ${key.currency} and account_type = ${key.type}::ledger.account_type`,
  )
  if (!found) throw new LedgerError('ledger_line_invalid', `account ${JSON.stringify(key)} could not be created`)
  return found.id
}

/** Post one entry. Returns the existing entry, unchanged, when the key was already posted. */
export async function postJournal(tx: Tx, p: Posting): Promise<{ entryId: string; replayed: boolean }> {
  assertBalanced(p)

  const existing = await one<{ id: string }>(
    tx,
    raw`select id from ledger.journal_entry where idempotency_key = ${p.idempotencyKey}`,
  )
  if (existing) return { entryId: existing.id, replayed: true }

  const entry = await one<{ id: string }>(
    tx,
    raw`insert into ledger.journal_entry (idempotency_key, external_ref, currency, description, reverses_entry_id, posted_at)
        values (${p.idempotencyKey}, ${p.externalRef ?? null}, ${p.currency}, ${p.description},
                ${p.reversesEntryId ?? null}::uuid, ops.now())
        on conflict (idempotency_key) do nothing
        returning id`,
  )
  if (!entry) {
    // Lost a race with an identical posting: the other writer's entry is the entry.
    const raced = await one<{ id: string }>(tx, raw`select id from ledger.journal_entry where idempotency_key = ${p.idempotencyKey}`)
    if (!raced) throw new LedgerError('ledger_entry_unknown', `entry ${p.idempotencyKey} vanished`)
    return { entryId: raced.id, replayed: true }
  }

  for (const line of p.lines) {
    const accountId = await ensureAccount(tx, line.account)
    await rows(
      tx,
      raw`insert into ledger.journal_line (entry_id, account_id, debit, credit, currency, memo, at)
          values (${entry.id}::uuid, ${accountId}::uuid, ${amount(line.debit).toDP(SIX_DP).toString()}::numeric,
                  ${amount(line.credit).toDP(SIX_DP).toString()}::numeric, ${p.currency}, ${line.memo ?? null}, ops.now())`,
    )
  }
  return { entryId: entry.id, replayed: false }
}

/** Rule 3: the mirror image of an entry, pointing back at it. */
export async function reverseJournal(
  tx: Tx,
  entryId: string,
  idempotencyKey: string,
  description: string,
): Promise<{ entryId: string; replayed: boolean }> {
  const head = await one<{ currency: string; external_ref: string | null }>(
    tx,
    raw`select currency, external_ref from ledger.journal_entry where id = ${entryId}::uuid`,
  )
  if (!head) throw new LedgerError('ledger_entry_unknown', `no journal entry ${entryId} to reverse`)
  const lines = await rows<{
    tenant_id: string | null
    counterparty_tenant_id: string | null
    currency: string
    account_type: AccountType
    debit: string
    credit: string
    memo: string | null
  }>(
    tx,
    raw`select a.tenant_id, a.counterparty_tenant_id, a.currency, a.account_type::text as account_type,
               l.debit::text as debit, l.credit::text as credit, l.memo
          from ledger.journal_line l join ledger.account a on a.id = l.account_id
         where l.entry_id = ${entryId}::uuid order by l.id`,
  )
  return postJournal(tx, {
    idempotencyKey,
    currency: head.currency,
    description,
    externalRef: head.external_ref ?? undefined,
    reversesEntryId: entryId,
    lines: lines.map((l) => ({
      account: { tenantId: l.tenant_id, counterpartyTenantId: l.counterparty_tenant_id, currency: l.currency, type: l.account_type },
      debit: dec(l.credit).gt(0) ? l.credit : undefined,
      credit: dec(l.debit).gt(0) ? l.debit : undefined,
      memo: l.memo ? `reversal: ${l.memo}` : 'reversal',
    })),
  })
}

/**
 * Rule 5: move `from.amount` in one currency to `to.amount` in another. Two entries, each
 * balanced in its own currency against the platform `fx` account — so the ledger never
 * holds a mixed entry and the FX position is an account balance anyone can read.
 */
export function fxCross(input: {
  idempotencyKey: string
  description: string
  externalRef?: string
  from: { account: AccountKey; amount: DecimalLike }
  to: { account: AccountKey; amount: DecimalLike }
}): [Posting, Posting] {
  const fxFrom: AccountKey = { tenantId: null, counterpartyTenantId: null, currency: input.from.account.currency, type: 'fx' }
  const fxTo: AccountKey = { tenantId: null, counterpartyTenantId: null, currency: input.to.account.currency, type: 'fx' }
  return [
    {
      idempotencyKey: `${input.idempotencyKey}:out`,
      currency: input.from.account.currency,
      description: `${input.description} (FX out)`,
      externalRef: input.externalRef,
      lines: [
        { account: fxFrom, debit: input.from.amount, memo: 'fx out' },
        { account: input.from.account, credit: input.from.amount },
      ],
    },
    {
      idempotencyKey: `${input.idempotencyKey}:in`,
      currency: input.to.account.currency,
      description: `${input.description} (FX in)`,
      externalRef: input.externalRef,
      lines: [
        { account: input.to.account, debit: input.to.amount },
        { account: fxTo, credit: input.to.amount, memo: 'fx in' },
      ],
    },
  ]
}

export { collectPosting, entryKey, entryKindOf, LEDGER_ENTRY_KIND, payoutPosting, settlementLedgerKeys, type LedgerEntryKind } from './rules'
