/* The daily reconciliation, in two legs. 05 §4.4 ("daily three-way reconciliation: ledger ↔ Stripe balance transactions ↔
   provider billing as observed through Layer 0; a break over $0.01 is a Sev-2 and blocks"), Invariant 22, plan ADR-17;
   Round 4 · Part 3 (plan "PART 3": "recon splits into money (ledger vs processor cache, exact to 0.01, open settlements
   only — `WINDOW_FROM` 2020 goes) and obligation (statement vs buyer connector, 0.5 %/2 % bands; `unobserved` = Sev-3
   note)").

   THE MONEY LEG (lane L3a). Over every OPEN settlement — collected, neither paid out nor refunded, i.e. money the
   processor is holding for a payee right now:
     ledger      what our books hold in processor clearing for the slice (every entry keyed to it: the collection, net of
                 a payout or a refund once there is one)
     processor   what the processor's balance transactions say for the slice's business ref, from the CACHE
                 `ops.processor_balance_tx` (0613) — collections less refunds less payouts — refreshed by
                 `syncBalanceTransactions` (processor_sync's walk) at the start of the run
   Apart by more than 0.01 is a break (`ledger_processor`): one `ops.reconciliation_run` row per counterparty with a break
   (`status = 'breaks_open'`, `sev = 2`, `blocks_counterparty_tenant_id`) — the row `market.settlement`'s payout trigger
   reads — and a Sev-2 page.

   THE OBLIGATION LEG (lane L10; CONNECT LIST row 33). The provider's execution statement — what it says it bills the
   buyer for the slice, entered on the execution form (`market.provider_billing_observation`, 0612) — against what the
   BUYER'S OWN connector shows that provider billing it over the statement's period (`register.usage_line`, Layer 0, on
   the account the execution names). Bands and timing: lib/recon/obligation.ts. One-sided for now (the
   connector side is all the buyer's cost on the account, not yet the slice's): only a connector BELOW the statement can
   warn or break; above it is a pass. A break (> 2 % below) is a Sev-2
   `ledger_provider_billing` run row blocking both parties; a warn (0.5–2 %) is a Sev-3 note; nothing on the buyer's side
   (`unobserved`) or nothing comparable (`currency_mismatch`) is a Sev-3 note, never a guess. The reading is written
   back on the statement's row (its outcome columns only).

   THE TAUTOLOGY IS GONE. The old third leg compared the ledger with `mock.provider_billing_obs`, which `recordExecution`
   filled with the settlement's own transfer amount — the ledger against itself, a leg that could never break. An
   executed slice with no statement on file (the form's field is optional in stage A) is counted (`unstated`) and is not
   a note: there is nothing to reconcile, and nothing is invented to stand in for it.

   A clean day writes one `clean` row, so the absence of breaks is itself a recorded observation. Amounts compare within a
   currency; a slice's money legs share the settlement currency by construction. */
import { Decimal, dec, ZERO } from '@/domain/decimal'
import { adapters } from '@/adapters'
import { withSession } from '@/lib/db/withSession'
import { clock } from '@/lib/clock'
import { jobActor, systemCtx } from '@/lib/actions/transfers/actor'
import { syncBalanceTransactions } from '@/lib/actions/transfers/core/processor-sync'
import { raw, rows } from '@/lib/queries/transfers/sql'
import { obligationTiming, obligationReading, obligationSeverity, type ObligationVerdict } from '@/lib/recon/obligation'

export interface ObligationSummary {
  /** Statements judged this run (the period closed and ingested). */
  judged: number
  pass: number
  warn: number
  break: number
  unobserved: number
  currencyMismatch: number
  /** Statements whose period is still open or not yet ingested. */
  observing: number
  /** Executed slices with no statement on file (not a note: nothing to reconcile). */
  unstated: number
}

export interface ReconResult {
  slices: number
  breaks: number
  runs: number
  blocked: string[]
  obligation: ObligationSummary
}

interface SliceLeg {
  slice_id: string
  seller: string
  buyer: string
  currency: string
  ledger: string
  processor: string
}

interface StatementRow {
  id: string
  slice_id: string
  seller: string
  buyer: string
  provider: string
  buyer_provider_ref: string
  statement_amount: string
  statement_currency: string
  period_start: string
  period_end: string
  verdict: ObligationVerdict | null
}

const BREAK_THRESHOLD = new Decimal('0.01')

type PartyBreaks = Map<string, { slices: string[]; max: Decimal; currency: string; detail: Record<string, string | null>[] }>

function attribute(into: PartyBreaks, parties: readonly string[], sliceId: string, worst: Decimal, currency: string, detail: Record<string, string | null>) {
  for (const party of parties) {
    const entry = into.get(party) ?? { slices: [], max: ZERO, currency, detail: [] }
    entry.slices.push(sliceId)
    entry.max = Decimal.max(entry.max, worst)
    entry.detail.push(detail)
    into.set(party, entry)
  }
}

export async function runRecon(): Promise<ReconResult> {
  const ctx = systemCtx(jobActor('recon'))
  const now = clock().iso()
  const today = now.slice(0, 10)
  const a = await adapters()

  // The processor leg is the cache; it is brought up to date first, so the comparison is with what the processor says
  // now. A processor that cannot be reached fails the run (the job records it) rather than reading a stale cache.
  await syncBalanceTransactions()

  // ── the money leg ──────────────────────────────────────────────────────────────────────────────────────────────
  const slices = await withSession(ctx, (tx) =>
    rows<SliceLeg>(
      tx,
      raw`select s.id as slice_id, s.tenant_id as seller, s.buyer_tenant_id as buyer, btrim(st.currency) as currency,
                 coalesce((
                   select sum(l.debit) - sum(l.credit)
                     from ledger.journal_entry je
                     join ledger.journal_line l on l.entry_id = je.id
                     join ledger.account acc on acc.id = l.account_id
                    where je.external_ref = s.id::text
                      and acc.account_type = 'processor_clearing'
                 ), 0)::text as ledger,
                 coalesce((
                   select sum(case b.kind when 'collect' then b.amount when 'refund' then -b.amount when 'payout' then -b.amount else 0 end)
                     from ops.processor_balance_tx b
                    where b.slice_id = s.id and btrim(b.currency) = btrim(st.currency)
                 ), 0)::text as processor
            from market.slice s join market.settlement st on st.slice_id = s.id
           where st.payout_at is null and st.refunded_at is null
           order by s.id`,
    ),
  )

  const money: PartyBreaks = new Map()
  let moneyBreaks = 0
  for (const s of slices) {
    const gap = dec(s.ledger).minus(dec(s.processor)).abs()
    if (!gap.gt(BREAK_THRESHOLD)) continue
    moneyBreaks++
    attribute(money, [s.buyer, s.seller], s.slice_id, gap, s.currency, { slice_id: s.slice_id, ledger_vs_processor: gap.toDP(6).toString() })
  }

  // ── the obligation leg ─────────────────────────────────────────────────────────────────────────────────────────
  const statements = await withSession(ctx, (tx) =>
    rows<StatementRow>(
      tx,
      raw`select o.id, o.slice_id, o.seller_tenant_id as seller, o.buyer_tenant_id as buyer, o.provider::text as provider,
                 o.buyer_provider_ref, o.statement_amount::text as statement_amount, btrim(o.statement_currency) as statement_currency,
                 o.period_start::text as period_start, o.period_end::text as period_end, o.verdict
            from market.provider_billing_observation o
           where o.verdict is null or o.verdict = 'unobserved'
           order by o.period_end, o.slice_id`,
    ),
  )
  const unstated = await withSession(ctx, (tx) =>
    rows<{ n: string }>(
      tx,
      raw`select count(*)::text as n
            from market.execution_confirmation e
           where not exists (select 1 from market.provider_billing_observation o where o.slice_id = e.slice_id)`,
    ),
  )

  const obligation: ObligationSummary = { judged: 0, pass: 0, warn: 0, break: 0, unobserved: 0, currencyMismatch: 0, observing: 0, unstated: Number.parseInt(unstated[0]?.n ?? '0', 10) }
  const obligationBreaks: PartyBreaks = new Map()
  const notes: { severity: 'sev2' | 'sev3'; code: string; summary: string; ref: string }[] = []

  for (const o of statements) {
    const timing = obligationTiming(o.period_end, today, o.verdict)
    if (timing === 'observing') {
      obligation.observing++
      continue
    }
    if (timing !== 'due') continue
    const connector = await withSession(ctx, async (tx) => {
      const accounts = await rows<{ n: string }>(
        tx,
        raw`select count(*)::text as n from register.provider_account
             where tenant_id = ${o.buyer}::uuid and provider = ${o.provider}::register.provider_kind
               and external_account_id = ${o.buyer_provider_ref} and revoked_at is null`,
      )
      const totals = await rows<{ currency: string; cost: string; n: string }>(
        tx,
        raw`select btrim(u.currency) as currency, sum(u.cost)::text as cost, count(*)::text as n
              from register.usage_line_current u
             where u.tenant_id = ${o.buyer}::uuid and u.provider = ${o.provider}::register.provider_kind
               and u.account_ref = ${o.buyer_provider_ref}
               and u.occurred_on >= ${o.period_start}::date and u.occurred_on < ${o.period_end}::date
             group by btrim(u.currency)`,
      )
      return {
        connected: Number.parseInt(accounts[0]?.n ?? '0', 10) > 0,
        rows: totals.reduce((n, t) => n + Number.parseInt(t.n, 10), 0),
        byCurrency: new Map(totals.map((t) => [t.currency.toUpperCase(), t.cost] as const)),
      }
    })
    const reading = obligationReading({ amount: o.statement_amount, currency: o.statement_currency }, connector)
    obligation.judged++
    if (reading.verdict === 'pass') obligation.pass++
    else if (reading.verdict === 'warn') obligation.warn++
    else if (reading.verdict === 'break') obligation.break++
    else if (reading.verdict === 'unobserved') obligation.unobserved++
    else obligation.currencyMismatch++

    await withSession(ctx, (tx) =>
      rows(
        tx,
        raw`update market.provider_billing_observation
               set verdict = ${reading.verdict}, connector_amount = ${reading.connectorAmount?.toDP(6).toString() ?? null}::numeric,
                   connector_rows = ${connector.rows}, delta_pct = ${reading.deltaPct?.toString() ?? null}::numeric, checked_at = ops.now()
             where id = ${o.id}::uuid`,
      ),
    )

    if (reading.verdict === 'break') {
      attribute(obligationBreaks, [o.buyer, o.seller], o.slice_id, reading.deltaAbs ?? ZERO, o.statement_currency, {
        slice_id: o.slice_id,
        statement_vs_connector: reading.deltaAbs?.toDP(6).toString() ?? null,
        delta_pct: reading.deltaPct?.toString() ?? null,
      })
    }
    const severity = obligationSeverity(reading.verdict)
    if (severity === 'sev3') {
      notes.push({
        severity,
        code: `recon.obligation_${reading.verdict}`,
        summary:
          reading.verdict === 'warn'
            ? 'the buyer\'s connector differs from the provider\'s statement by more than 0.5 % and at most 2 % (a note, no block)'
            : reading.verdict === 'currency_mismatch'
              ? 'the buyer\'s connector bills this provider in another currency than the statement; nothing is converted'
              : `nothing on the buyer's side to compare with the provider's statement yet (${reading.reason ?? 'no_rows'})`,
        ref: `slice:${o.slice_id}`,
      })
    }
  }

  // ── the run rows ───────────────────────────────────────────────────────────────────────────────────────────────
  const blocked: string[] = []
  let runs = 0
  await withSession(ctx, async (tx) => {
    if (money.size === 0 && obligationBreaks.size === 0) {
      await rows(
        tx,
        raw`insert into ops.reconciliation_run (kind, ran_at, scope_ref, break_count, breaks, max_break_abs, currency, status)
            values ('ledger_processor', ops.now(), ${`daily:${today}`}, 0, '[]'::jsonb, 0, 'USD', 'clean')`,
      )
      runs = 1
      return
    }
    for (const [kind, parties] of [['ledger_processor', money], ['ledger_provider_billing', obligationBreaks]] as const) {
      for (const [party, e] of parties) {
        // Already blocked and unresolved: do not stack a second run.
        const open = await rows<{ id: string }>(
          tx,
          raw`select id from ops.reconciliation_run where status = 'breaks_open' and blocks_counterparty_tenant_id = ${party}::uuid limit 1`,
        )
        if (!blocked.includes(party)) blocked.push(party)
        if (open.length) continue
        await rows(
          tx,
          raw`insert into ops.reconciliation_run (kind, ran_at, scope_ref, break_count, breaks, max_break_abs, currency, status,
                                                  blocks_counterparty_tenant_id, sev)
              values (${kind}::ops.recon_kind, ops.now(), ${`daily:${today}`}, ${e.slices.length},
                      ${JSON.stringify(e.detail)}::jsonb, ${e.max.toDP(6).toString()}::numeric, ${e.currency}, 'breaks_open', ${party}::uuid, 2)`,
        )
        runs++
      }
    }
    runs = Math.max(1, runs)
  })

  for (const party of blocked) {
    await a.pager.page({
      severity: 'sev2',
      code: 'recon.break',
      summary: `reconciliation break (money over 0.01, or the provider's statement over 2 % from the buyer's connector) — settlements for this counterparty are blocked (05 §4.4; Invariant 22)`,
      ref: `tenant:${party}`,
    })
  }
  for (const n of notes) await a.pager.page(n)

  return { slices: slices.length, breaks: moneyBreaks + obligation.break, runs, blocked, obligation }
}

