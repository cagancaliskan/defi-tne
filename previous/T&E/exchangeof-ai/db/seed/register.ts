/* The Register's seed (P5-A brief §5).

   The rule this file keeps: SEED = PRODUCT PATH. Accounts are written the way the connect
   flow writes them (a secret NAME, the probed read-only scopes); usage arrives through the
   nightly job's loader (`registerRefresh()` → fixtures → checks 1–10 → `usage_line`);
   forecasts, spreads and lease rows are the job's own output, not hand-typed numbers. What
   is hand-entered here is exactly what a human enters in the product: commitment terms from
   an Order Form, with the clause each term was read from (16 §4.4).

   Every figure in a commitment below is a FIXTURE value `[EST]` — a synthetic Order Form
   sized against the synthetic usage in adapters/fixtures — never a corpus number. Every
   date is relative to CLOCK_EPOCH (2026-09-14). Ids are uuid v5 names, so other packages
   can reference these rows without a lookup:

     commitment:<tenant>:<key>       e.g. commitment:northwind:azure-ptu (the live-print slice)
     provider_account:<tenant>:<provider>
     report_run:northwind:{latest,revoked,expired}

   Exhibits (brief §5), on the demo set (Stage 3): Northwind's six commitments (Anthropic
   minimum with the Desk engagement and termination_fee NULL; Azure PTU ≥120 days, saveable, the
   listing slice; OpenAI prepaid credits with rollover='unknown', unverified; an umbrella MACC
   with two leaves; a dedicated-hardware cluster), entered by its owner and verified by its
   Trader; Anadolu Enerji's TRY PTU, filed under its Üretim department, with workloads whose
   teams are its two departments (the Spend filter's match); Bosphorus's two sources; a connector
   refusal with the prefix only, a revoked source, a reviewed and a draft lease row, three report
   runs, an idempotent replay run. The five seller PTUs, Harbourline's >2% month and Meridian's
   20-day history went with their organisations (plan Part 4b). */
import { sql as dsql } from 'drizzle-orm'

import { adapters } from '@/adapters'
import { PROVIDER_ADAPTERS, READ_ONLY_SCOPES, secretNameFor, type ConnectedProvider } from '@/adapters/shared/providers'
import { withSession } from '@/lib/db/withSession'
import { writeAudit } from '@/lib/queries/auth/audit'
import { generateReport } from '@/lib/report/generate'
import { accountsOf, addDays, fixtureSlugFor, refreshAccount, registerRefresh } from '@/lib/jobs/register'
import { STRAND_MODEL_VERSION } from '@/domain/strand'
import type { SeedContext } from './index'
import { id } from './ids'
import { dateFromEpoch, fromEpoch } from './scenario'

export const SEED_NAME = 'register'

type AccountSpec = {
  provider: ConnectedProvider | 'aws_bedrock'
  externalAccountId: string
  displayName: string
  rotatedDaysAgo: number
  revokedDaysAgo?: number
}

type CommitmentSpec = {
  key: string
  provider: string
  accountProvider?: string
  kind: 'prepaid_credit' | 'spend_minimum' | 'reserved_throughput' | 'guaranteed_capacity' | 'cloud_commit' | 'priority_tier'
  label: string
  amount: string
  currency: 'USD' | 'TRY'
  startsDays: number
  endsDays: number
  rollover: 'forfeit' | 'rollover' | 'partial_rollover' | 'unknown'
  lockedModels?: string[]
  minDraw?: string
  overage?: 'list' | 'contracted' | 'unknown'
  trueUp?: boolean | null
  earlyCancel?: string | null
  terminationFee?: string | null
  exchangeable?: boolean
  cliff?: string | null
  finalExchangeUsed?: boolean
  scopeChangeable?: boolean | null
  portable?: boolean | null
  parentKey?: string
  dedicatedHardware?: boolean
  committedRate?: { rate: string; unit: string; currency: 'USD' | 'TRY' }
  instrument?: string
  region?: string
  dataClass?: string
  economicStructure?: 'prepaid' | 'take_or_pay'
  verifiedBy?: string
  verifiedDaysAgo?: number
  enteredBy: string
  orderForm: { page1: string; page2: string }
  clauses: Record<string, { page: number; quote: string } | null>
  stepChanges?: { effectiveDays: number; factor: string; note: string }[]
}

type WorkloadSpec = { key: string; name: string; team: string }
type TenantSpec = {
  key: string
  accounts: AccountSpec[]
  commitments: CommitmentSpec[]
  /** Workloads and their attribution rules, written before the first ingest (team_ref is
   *  stamped at load). `owner` is the seat that owns them. */
  workloads?: { owner: string; list: WorkloadSpec[] }
  /** 0208: commitments filed under a department (`department:<tenant>:<key>`). */
  departments?: Record<string, string>
}

const AZURE_CLIFF = '2027-02-01'

/** Offsets from the epoch as calendar dates, via the seed's own clock helpers. */
function d(days: number): string {
  return dateFromEpoch(days)
}

const TENANTS: TenantSpec[] = [
  {
    key: 'northwind',
    workloads: { owner: 'northwind-owner', list: [
      { key: 'support-copilot', name: 'Support copilot', team: 'Customer Experience' },
      { key: 'research', name: 'Applied research', team: 'Applied Research' },
      { key: 'core-platform', name: 'Core platform', team: 'Platform' },
    ] },
    accounts: [
      { provider: 'anthropic', externalAccountId: 'org_northwind_main', displayName: 'Anthropic — Northwind org', rotatedDaysAgo: 172 },
      { provider: 'openai', externalAccountId: 'org-northwind-platform', displayName: 'OpenAI — platform org', rotatedDaysAgo: 64 },
      { provider: 'azure_foundry', externalAccountId: 'mca-northwind-billing-profile', displayName: 'Azure — MCA billing profile', rotatedDaysAgo: 41 },
      { provider: 'aws_bedrock', externalAccountId: '401122334455', displayName: 'AWS — legacy payer account', rotatedDaysAgo: 210, revokedDaysAgo: 38 },
    ],
    commitments: [
      {
        key: 'anthropic-minimum', provider: 'anthropic', kind: 'spend_minimum',
        label: 'Anthropic enterprise minimum 2026–27', amount: '300000.000000', currency: 'USD',
        startsDays: -166, endsDays: 198, rollover: 'forfeit', overage: 'list', trueUp: true,
        earlyCancel: 'No termination for convenience. Sec 8.2.', terminationFee: null,
        enteredBy: 'northwind-owner', verifiedBy: 'northwind-trader', verifiedDaysAgo: 150,
        orderForm: {
          page1: 'Order Form — Anthropic enterprise agreement. Committed Spend: USD 300,000. Term: twelve (12) months from the Effective Date of 1 April 2026.',
          page2: 'Unused Committed Spend shall not carry forward. Usage in excess of Committed Spend is billed at the then-current list rates. No termination for convenience (Sec 8.2).',
        },
        clauses: {
          amount: { page: 1, quote: 'Committed Spend: USD 300,000.' },
          ends_on: { page: 1, quote: 'Term: twelve (12) months from the Effective Date' },
          rollover: { page: 2, quote: 'Unused Committed Spend shall not carry forward.' },
          overage_rate_basis: { page: 2, quote: 'billed at the then-current list rates' },
          termination_fee: null,
        },
        stepChanges: [{ effectiveDays: 17, factor: '1.4000', note: 'Customer-declared launch: support copilot to all regions (+40% from 2026-10-01)' }],
      },
      {
        key: 'azure-macc', provider: 'azure_foundry', kind: 'cloud_commit',
        label: 'Microsoft Azure Consumption Commitment (MACC)', amount: '600000.000000', currency: 'USD',
        startsDays: -348, endsDays: 381, rollover: 'forfeit', overage: 'contracted', trueUp: false,
        earlyCancel: 'Shortfall invoiced at the end of the term.', terminationFee: null,
        enteredBy: 'northwind-owner', verifiedBy: 'northwind-trader', verifiedDaysAgo: 300,
        orderForm: {
          page1: 'Microsoft Customer Agreement — Azure Consumption Commitment. Commitment amount USD 600,000 over twenty-four months.',
          page2: 'Eligible Azure consumption, including reservations purchased under this billing profile, decrements the commitment. Any shortfall is invoiced at term end.',
        },
        clauses: {
          amount: { page: 1, quote: 'Commitment amount USD 600,000 over twenty-four months.' },
          ends_on: { page: 1, quote: 'over twenty-four months' },
          early_cancel_terms: { page: 2, quote: 'Any shortfall is invoiced at term end.' },
        },
      },
      {
        key: 'azure-ptu', provider: 'azure_foundry', kind: 'reserved_throughput', parentKey: 'azure-macc',
        label: 'Azure OpenAI PTU reservation — West Europe', amount: '260000.000000', currency: 'USD',
        startsDays: -225, endsDays: 320, rollover: 'forfeit', lockedModels: ['gpt-5.6-ptu'], overage: 'contracted', trueUp: false,
        earlyCancel: 'Cancellation refunds pro-rata subject to the rolling twelve-month cancellation limit.', terminationFee: '12000.000000',
        exchangeable: true, cliff: AZURE_CLIFF, finalExchangeUsed: false, scopeChangeable: false, portable: false,
        committedRate: { rate: '138.0000000000', unit: 'per_ptu_month', currency: 'USD' },
        instrument: 'azure_ptu', region: 'westeurope', dataClass: 'D2', economicStructure: 'prepaid',
        enteredBy: 'northwind-owner', verifiedBy: 'northwind-trader', verifiedDaysAgo: 200,
        orderForm: {
          page1: 'Reservation order — Azure OpenAI Provisioned Throughput, West Europe, model gpt-5.6. Term eighteen months from 1 February 2026. Price per PTU-month USD 138.',
          page2: 'Reservations may be exchanged subject to the exchange policy in effect; early termination fee USD 12,000 [fixture].',
        },
        clauses: {
          // No aggregate dollar figure appears anywhere in the Order Form — only the
          // per-PTU-month rate and the term — so `amount` is unknown, not a guess (16 §4.4),
          // even though the record carries a fixture total (P5-A#? followup: seed rows must
          // never leave a QUOTE_REQUIRED field silently unquoted-and-not-unknown).
          amount: null,
          committed_rate: { page: 1, quote: 'Price per PTU-month USD 138.' },
          locked_models: { page: 1, quote: 'Azure OpenAI Provisioned Throughput, West Europe, model gpt-5.6' },
          ends_on: { page: 1, quote: 'Term eighteen months from 1 February 2026.' },
          exchangeable: { page: 2, quote: 'Reservations may be exchanged subject to the exchange policy in effect' },
          termination_fee: { page: 2, quote: 'early termination fee USD 12,000' },
        },
      },
      {
        key: 'azure-payg', provider: 'azure_foundry', kind: 'spend_minimum', parentKey: 'azure-macc',
        label: 'Azure Foundry pay-as-you-go draw under the MACC', amount: '220000.000000', currency: 'USD',
        startsDays: -348, endsDays: 16, rollover: 'forfeit', overage: 'list', trueUp: null,
        earlyCancel: null, terminationFee: null,
        enteredBy: 'northwind-owner', verifiedBy: 'northwind-trader', verifiedDaysAgo: 300,
        orderForm: {
          page1: 'Azure Foundry consumption earmark under the MACC: USD 220,000 through 30 September 2026.',
          page2: 'Earmarked consumption not drawn by the end date lapses into the umbrella commitment balance.',
        },
        clauses: {
          amount: { page: 1, quote: 'USD 220,000 through 30 September 2026.' },
          ends_on: { page: 1, quote: 'through 30 September 2026' },
          rollover: { page: 2, quote: 'lapses into the umbrella commitment balance' },
        },
      },
      {
        key: 'openai-prepaid', provider: 'openai', kind: 'prepaid_credit',
        label: 'OpenAI prepaid credits 2026', amount: '90000.000000', currency: 'USD',
        startsDays: -256, endsDays: 108, rollover: 'unknown', overage: 'unknown', trueUp: null,
        earlyCancel: null, terminationFee: null,
        enteredBy: 'northwind-owner',
        orderForm: {
          page1: 'OpenAI Order Form — prepaid usage credits USD 90,000, valid from 1 January 2026 to 31 December 2026.',
          page2: 'Credits are non-refundable. [The expiry treatment of unused credits is not stated in this Order Form.]',
        },
        clauses: {
          amount: { page: 1, quote: 'prepaid usage credits USD 90,000' },
          ends_on: { page: 1, quote: 'valid from 1 January 2026 to 31 December 2026' },
          rollover: null,
        },
      },
      {
        key: 'gpu-cluster', provider: 'together', kind: 'guaranteed_capacity', dedicatedHardware: true,
        label: 'Reserved H100 cluster — named racks (Nebius)', amount: '480000.000000', currency: 'USD',
        startsDays: -75, endsDays: 289, rollover: 'forfeit', overage: 'contracted', trueUp: false,
        earlyCancel: 'Fees for the reserved term are payable in full.', terminationFee: '480000.000000',
        enteredBy: 'northwind-owner',
        orderForm: {
          page1: 'Capacity reservation — 64 × H100 in named racks R12–R15, dedicated to the Customer for twelve months from 1 July 2026.',
          page2: 'Fees for the reserved term are payable in full whether or not the capacity is used.',
        },
        clauses: {
          // No dollar total is stated anywhere in the reservation text — unknown, not a guess.
          amount: null,
          ends_on: { page: 1, quote: 'for twelve months from 1 July 2026' },
          dedicated_hardware: { page: 1, quote: 'in named racks R12–R15, dedicated to the Customer' },
          termination_fee: { page: 2, quote: 'payable in full whether or not the capacity is used' },
        },
      },
    ],
  },
  {
    key: 'anadolu-enerji',
    /* The teams are the company's two departments, by name: the Spend and Reports filters match
       a department to `team_ref` by its name (Stage 3, lane C). The fixture's project refs are
       the same three as Northwind's. */
    workloads: { owner: 'anadolu-enerji-owner', list: [
      { key: 'support-copilot', name: 'Müşteri asistanı', team: 'Ticaret' },
      { key: 'research', name: 'Araştırma', team: 'Üretim' },
      { key: 'core-platform', name: 'Çekirdek platform', team: 'Üretim' },
    ] },
    departments: { 'azure-ptu-try': 'uretim' },
    accounts: [{ provider: 'azure_foundry', externalAccountId: 'mca-anadolu-enerji', displayName: 'Azure — MCA faturalandırma profili', rotatedDaysAgo: 90 }],
    commitments: [
      {
        key: 'azure-ptu-try', provider: 'azure_foundry', kind: 'reserved_throughput',
        label: 'Azure OpenAI PTU rezervasyonu (TRY)', amount: '450000.000000', currency: 'TRY',
        startsDays: -197, endsDays: 167, rollover: 'forfeit', lockedModels: ['gpt-5.6-ptu'], overage: 'contracted', trueUp: false,
        earlyCancel: null, terminationFee: null, exchangeable: true, cliff: AZURE_CLIFF, finalExchangeUsed: false,
        committedRate: { rate: '6450.0000000000', unit: 'per_ptu_month', currency: 'TRY' },
        instrument: 'azure_ptu', region: 'westeurope', dataClass: 'D2', economicStructure: 'prepaid',
        enteredBy: 'anadolu-enerji-owner', verifiedBy: 'anadolu-enerji-signing', verifiedDaysAgo: 180,
        orderForm: { page1: 'Rezervasyon siparişi — Azure OpenAI PTU, TRY 450.000, 1 Mart 2026 başlangıçlı on iki ay.', page2: 'PTU-ay başına fiyat TRY 6.450.' },
        clauses: {
          amount: { page: 1, quote: 'TRY 450.000' },
          ends_on: { page: 1, quote: '1 Mart 2026 başlangıçlı on iki ay' },
          committed_rate: { page: 2, quote: 'PTU-ay başına fiyat TRY 6.450.' },
        },
      },
    ],
  },
  {
    key: 'bosphorus',
    accounts: [
      { provider: 'openai', externalAccountId: 'org-bosphorus', displayName: 'OpenAI — org', rotatedDaysAgo: 33 },
      { provider: 'azure_foundry', externalAccountId: 'sub-bosphorus-payg', displayName: 'Azure — kullandıkça öde', rotatedDaysAgo: 9 },
    ],
    commitments: [],
  },
]

/** Fixture model slugs the P1 grade map does not carry. Grade assignment `[EST]`, the same
 *  basis as P1's own 42 rows (16 §6.1 bands; the slug→band call is ours). */
const EXTRA_GRADES: { slug: string; grade: 'G1' | 'G2' | 'G3' | 'G4'; provider: string }[] = [
  { slug: 'gpt-5.6', grade: 'G1', provider: 'openai' },
  { slug: 'gpt-5.6-ptu', grade: 'G1', provider: 'azure_foundry' },
  { slug: 'gpt-5.6-mini', grade: 'G3', provider: 'azure_foundry' },
  { slug: 'gemini-3.1-pro', grade: 'G1', provider: 'google_vertex' },
  { slug: 'text-embedding-3-large', grade: 'G4', provider: 'openai' },
  { slug: 'anthropic.claude-sonnet-4-5-v1:0', grade: 'G2', provider: 'aws_bedrock' },
]

function user(seat: string): string {
  return id(`user:${seat}`)
}

function tenantCtx(tenantKey: string, seat: string, role: string) {
  return { tenantId: id(`tenant:${tenantKey}`), userId: user(seat), orgType: 'customer' as const, role }
}

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const a = await adapters()

  // ── the grade map rows the fixtures need ──
  for (const g of EXTRA_GRADES) {
    await sql`
      INSERT INTO register.model_grade_map (model_slug, grade, provider, source_uri, effective_from)
      VALUES (${g.slug}, ${g.grade}, ${g.provider}::register.provider_kind,
              ${'[EST] fixture slug → 16 §6.1 grade band (P5-A seed); replace from the capture'}, ${d(-400)})
      ON CONFLICT (model_slug) DO NOTHING
    `
  }

  for (const t of TENANTS) {
    const tenantId = id(`tenant:${t.key}`)
    const exists = await sql<{ one: number }[]>`SELECT 1 AS one FROM core.tenant WHERE id = ${tenantId}`
    if (exists.length === 0) {
      log(`  register: tenant ${t.key} not seeded — skipped`)
      continue
    }

    // ── attribution: workloads and rules before the first ingest (team_ref is stamped at load)
    for (const [i, w] of (t.workloads?.list ?? []).entries()) {
      const wid = id(`workload:${t.key}:${w.key}`)
      await sql`
        INSERT INTO register.workload (id, tenant_id, key, display_name, team, owner_user_id, created_at)
        VALUES (${wid}, ${tenantId}, ${w.key}, ${w.name}, ${w.team}, ${user(t.workloads!.owner)}, ${fromEpoch(-380)})
        ON CONFLICT (id) DO NOTHING
      `
      await sql`
        INSERT INTO register.attribution_rule (id, tenant_id, seq, match, workload_id, team, active, created_at)
        VALUES (${id(`attribution_rule:${t.key}:${w.key}`)}, ${tenantId}, ${(i + 1) * 10},
                ${sql.json({ project_ref: w.key })}, ${wid}, ${w.team}, true, ${fromEpoch(-380)})
        ON CONFLICT (id) DO NOTHING
      `
    }

    // ── sources, as the connect flow writes them ──
    for (const acc of t.accounts) {
      const adapter = PROVIDER_ADAPTERS[acc.provider]
      const accountId = id(`provider_account:${t.key}:${acc.provider}`)
      // SEC-047 / 0203: one vault entry per account. harbourline aliases seller-04's fixture, so
      // `te/<fixture>/<adapter>` alone gave the two tenants one entry — and harbourline's revoked
      // account then emptied the credential seller-04's live account reads.
      const secretName = secretNameFor(fixtureSlugFor(t.key), adapter, accountId)
      await a.secrets.put(secretName, `mock-read-only-${t.key}-${acc.provider}`)
      const probe = await a.connectors[acc.provider]?.probeScopes(secretName)
      await sql`
        INSERT INTO register.provider_account
          (id, tenant_id, provider, external_account_id, display_name, adapter, secret_name, granted_scopes, probe_result,
           ingest_enabled, credential_rotated_at, revoked_at, created_at)
        VALUES (${accountId}, ${tenantId}, ${acc.provider}::register.provider_kind, ${acc.externalAccountId}, ${acc.displayName},
                ${adapter}, ${secretName}, ${[...(probe?.scopes ?? READ_ONLY_SCOPES[acc.provider])]}::text[],
                ${sql.json({ scopes: probe?.scopes ?? [], writeCapable: false, requestPathKey: false })},
                ${!acc.revokedDaysAgo}, ${fromEpoch(-acc.rotatedDaysAgo)},
                ${acc.revokedDaysAgo ? fromEpoch(-acc.revokedDaysAgo) : null}, ${fromEpoch(-400)})
        ON CONFLICT (id) DO NOTHING
      `
      if (acc.revokedDaysAgo) await a.secrets.revoke(secretName)
    }

    // ── commitments, from the Order Form, with the clause each term came from ──
    const fxRow = await sql<{ rate: string }[]>`SELECT rate::text AS rate FROM register.fx_rate WHERE base = 'USD' AND quote = 'TRY' AND rate_date <= ${d(0)} ORDER BY rate_date DESC LIMIT 1`
    const ordered = [...t.commitments].sort((x, y) => (x.parentKey ? 1 : 0) - (y.parentKey ? 1 : 0))
    for (const c of ordered) {
      const cid = id(`commitment:${t.key}:${c.key}`)
      const docText = `${c.orderForm.page1}\n\n--- page 2 ---\n\n${c.orderForm.page2}\n`
      const blob = await a.blobs.put(`tenant/${tenantId}/order-forms`, new TextEncoder().encode(docText), 'text/plain')
      const docId = id(`document:order_form:${t.key}:${c.key}`)
      await sql`
        INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
        VALUES (${docId}, ${tenantId}, 'order_form', ${blob.storageKey}, ${blob.sha256}, ${blob.byteSize}, 'text/plain',
                ${user(c.enteredBy)}, ${fromEpoch(c.startsDays - 3)})
        ON CONFLICT (id) DO NOTHING
      `
      const clauseRefs: Record<string, unknown> = {}
      for (const [field, ref] of Object.entries(c.clauses)) {
        clauseRefs[field] = ref ? { document_id: docId, page: ref.page, quote: ref.quote } : { unknown: true }
      }
      const provAccount = c.accountProvider ?? c.provider
      const accountRow = t.accounts.find((x) => x.provider === provAccount && !x.revokedDaysAgo)
      const usdRef = c.currency === 'USD' ? c.amount : fxRow[0] ? (await sql<{ v: string }[]>`SELECT round(${c.amount}::numeric / ${fxRow[0].rate}::numeric, 6)::text AS v`)[0].v : null
      await sql`
        INSERT INTO register.commitment
          (id, tenant_id, provider_account_id, provider, kind, label, amount, currency, amount_usd_ref, starts_on, ends_on,
           rollover, model_locked, locked_models, min_draw_per_period, overage_rate_basis, true_up_right, early_cancel_terms,
           termination_fee, termination_fee_currency, exchangeable, final_exchange_used, exchange_policy_cliff, scope_changeable,
           portable, parent_commitment_id, dedicated_hardware, promotional, source_document_id, clause_refs,
           committed_rate, committed_rate_unit, committed_rate_currency, data_quality, verified_by, verified_at,
           economic_structure, instrument, region, data_class, created_at, updated_at)
        VALUES (${cid}, ${tenantId}, ${accountRow ? id(`provider_account:${t.key}:${accountRow.provider}`) : null},
                ${c.provider}::register.provider_kind, ${c.kind}::register.commitment_kind, ${c.label}, ${c.amount}, ${c.currency},
                ${usdRef}, ${d(c.startsDays)}, ${d(c.endsDays)}, ${c.rollover}::register.rollover_treatment,
                ${!!c.lockedModels?.length}, ${c.lockedModels ?? []}::text[], ${c.minDraw ?? null}, ${c.overage ?? null},
                ${c.trueUp ?? null}, ${c.earlyCancel ?? null}, ${c.terminationFee ?? null}, ${c.terminationFee ? c.currency : null},
                ${!!c.exchangeable}, ${!!c.finalExchangeUsed}, ${c.cliff ?? null}, ${c.scopeChangeable ?? null}, ${c.portable ?? null},
                ${c.parentKey ? id(`commitment:${t.key}:${c.parentKey}`) : null}, ${!!c.dedicatedHardware}, false, ${docId},
                ${sql.json(clauseRefs as never)}, ${c.committedRate?.rate ?? null}, ${c.committedRate?.unit ?? null},
                ${c.committedRate?.currency ?? null}, ${c.verifiedBy ? 'verified' : 'unverified'}::register.verification_state,
                ${c.verifiedBy ? user(c.verifiedBy) : null}, ${c.verifiedBy ? fromEpoch(-(c.verifiedDaysAgo ?? 30)) : null},
                ${c.economicStructure ?? null}::market.economic_structure, ${c.instrument ?? null}::market.instrument_kind,
                ${c.region ?? null}, ${c.dataClass ?? null}, ${fromEpoch(c.startsDays - 2)}, ${fromEpoch(c.startsDays - 2)})
        ON CONFLICT (id) DO NOTHING
      `
      // SECURITY-R2 SEC2-027 (0205): the creation marker names the person who entered it — the
      // migrator's own insert leaves it unnamed, and an unnamed commitment is verified by the
      // terms check only.
      await sql`UPDATE register.commitment_revision SET changed_by = ${user(c.enteredBy)}
                 WHERE commitment_id = ${cid} AND version = 0 AND changed_by IS NULL`
      for (const s of c.stepChanges ?? []) {
        await sql`
          INSERT INTO register.commitment_step_change (id, tenant_id, commitment_id, effective_on, factor, source, note, created_at)
          VALUES (${id(`step_change:${t.key}:${c.key}:${s.effectiveDays}`)}, ${tenantId}, ${cid}, ${d(s.effectiveDays)}, ${s.factor},
                  'customer_declared', ${s.note}, ${fromEpoch(-10)})
          ON CONFLICT (id) DO NOTHING
        `
      }
      // 0208: the commitment filed under a department (as the migrator — exempt from the
      // person check only; the department is live and of the same company).
      const dept = t.departments?.[c.key]
      if (dept) {
        await sql`
          INSERT INTO register.commitment_department (commitment_id, tenant_id, department_id)
          VALUES (${cid}, ${tenantId}, ${id(`department:${t.key}:${dept}`)})
          ON CONFLICT (commitment_id) DO NOTHING
        `
      }
    }
  }

  // ── Northwind: one refused paste (prefix only) and one write-capable key, with the TM alert ──
  const northwind = id('tenant:northwind')
  const refusalId = id('connector_refusal:northwind:request_path_key')
  await sql`
    INSERT INTO register.connector_refusal (id, tenant_id, provider, reason, key_prefix_detected, detail, at)
    VALUES (${refusalId}, ${northwind}, 'anthropic', 'request_path_key', 'sk-ant-api03-',
            ${sql.json({ narrower: 'Admin API key (sk-ant-admin…) with usage and cost read only', discarded: true })}, ${fromEpoch(-3)})
    ON CONFLICT (id) DO NOTHING
  `
  await sql`
    INSERT INTO register.connector_refusal (id, tenant_id, provider, reason, key_prefix_detected, detail, at)
    VALUES (${id('connector_refusal:northwind:write_capable')}, ${northwind}, 'openai', 'write_capable', NULL,
            ${sql.json({ narrower: 'api.usage.read, api.costs.read' })}, ${fromEpoch(-20)})
    ON CONFLICT (id) DO NOTHING
  `
  await sql`
    INSERT INTO compliance.tm_alert (id, rule, subject_tenant_id, evidence, opened_at)
    VALUES (${id('tm_alert:northwind:request_path_key')}, 'TM6', ${northwind},
            ${sql.json({ signal: 'request_path_key_pasted', connector_refusal_id: refusalId, prefix: 'sk-ant-api03-', source: '08 §2.2; 16 §10.3' })},
            ${fromEpoch(-3)})
    ON CONFLICT (id) DO NOTHING
  `

  // ── the product path: the nightly job over every seeded tenant — run at most once per
  //    as_of (seed-idempotent.test.ts). `registerRefresh`/`refreshAccount` ARE the real
  //    nightly pipeline: every row they write — register.ingest_run, stranding_forecast,
  //    commitment_spread, lease_assessment, ops.reconciliation_run, plus their own
  //    ops.audit_event rows (register.connector.run, register.forecast.recompute) — is
  //    append-only by design (Invariant 15): a second call is a second real night, not a
  //    replay of the first, so no ON CONFLICT key can (or should) catch it.
  //
  //    Re-seeding this file is the SAME night told again, not a second one, so the job must
  //    not run twice for the same as_of. Without this guard a rerun still finds 0 NEW usage
  //    lines (usage_line is correctly keyed — Invariant 23) but still writes a fresh
  //    ingest_run/reconciliation_run/audit_event, AND — the larger effect — `computeTenant`
  //    reads every row in register.commitment for the tenant, not only the ones this file
  //    inserted: desk.ts, market-seller.ts, market-buyer.ts, transfers.ts and provider.ts all
  //    insert their own exhibit commitments (register.commitment) for the SAME tenants
  //    (northwind, seller-0N, anadolu-enerji, harbourline, meridian…), and every one of them
  //    runs AFTER register in SEED_ORDER. So a rerun of this file alone — exactly what
  //    seed-idempotent.test.ts does, one file at a time, after every file has already run
  //    once — "discovers" those exhibit commitments as if a new night had passed and
  //    forecasts/spreads/lease-screens each for the first time: genuinely new rows, not
  //    duplicates of anything this file wrote before (P5-A followup below).
  //
  //    Northwind's Azure PTU commitment always has horizon_days > 0 at the epoch, so a
  //    stranding_forecast row for it at `as_of = d(0)` is proof this whole block already ran
  //    for today — under any scenario, since TENANTS always seeds that commitment. ──
  const slugs = TENANTS.map((t) => t.key)
  const jobAlreadyRanToday = await sql<{ one: number }[]>`
    SELECT 1 AS one FROM register.stranding_forecast
     WHERE commitment_id = ${id('commitment:northwind:azure-ptu')} AND as_of = ${d(0)}::date
       AND model_version = ${STRAND_MODEL_VERSION}
  `
  if (jobAlreadyRanToday.length === 0) {
    const summary = await registerRefresh({ tenants: slugs, asOf: d(0), refreshViews: true })
    const rowsNew = summary.tenants.reduce((n, t) => n + t.accounts.reduce((m, x) => m + x.runs.reduce((k, r) => k + r.rowsNew, 0), 0), 0)
    log(`  register: nightly_refresh over ${summary.tenants.length} tenants — ${rowsNew} new usage lines`)

    // ── an idempotent replay: the closed month of d(0) again for Northwind's Anthropic
    //    source ⇒ 0 new rows (2026-08 on the pinned epoch; on the real date, the month before
    //    the seed's — the fixtures are re-dated to the same anchor) ──
    const nwAccounts = await accountsOf(northwind)
    const anthropic = nwAccounts.find((x) => x.provider === 'anthropic')
    if (anthropic) {
      const replayTo = addDays(`${d(0).slice(0, 7)}-01`, -1)
      const replayFrom = `${replayTo.slice(0, 7)}-01`
      const replay = await refreshAccount(northwind, anthropic, { today: d(0), from: replayFrom, to: replayTo })
      log(`  register: replay of ${replayTo.slice(0, 7)} — ${replay.runs.reduce((n, r) => n + r.rowsNew, 0)} new rows (expected 0)`)
    }
  } else {
    log(`  register: nightly_refresh already ran for ${d(0)} — skipped (idempotent reseed)`)
  }

  // ── observed_bilateral: every verified commitment with an attested rate (ADR-14) ──
  for (const t of TENANTS) {
    for (const c of t.commitments.filter((x) => x.verifiedBy && x.committedRate && x.instrument)) {
      await withSession(tenantCtx(t.key, c.verifiedBy as string, c.verifiedBy === 'northwind-trader' ? 'trader' : 'signing_officer'), (tx) =>
        tx.execute(sqlCall(id(`commitment:${t.key}:${c.key}`))),
      )
    }
  }

  // ── lease: the PTU reviewed by the owner (Northwind has no finance seat in the demo set),
  //    everything else stays DRAFT (Invariant 18) ──
  await sql`
    UPDATE register.lease_assessment
       SET reviewed_by = ${user('northwind-owner')}, reviewed_at = ${fromEpoch(-5)}
     WHERE commitment_id = ${id('commitment:northwind:azure-ptu')} AND reviewed_by IS NULL
  `

  // ── report runs: latest valid, one revoked, one expired — through P5-J's generateReport()
  //    (lib/report/generate.ts), so a seeded report renders all ten blocks, not the
  //    headline-only legacy note `insertReportRunIn` wrote (P5-J followup) ──
  const ownerActor = tenantCtx('northwind', 'northwind-owner', 'owner')
  const reportExhibits = [
    { id: id('report_run:northwind:expired'), kind: 'scan' as const, asOf: d(-20), generatedAt: fromEpoch(-20).toISOString(), expiresAt: fromEpoch(-6).toISOString(), revokedAt: null },
    { id: id('report_run:northwind:revoked'), kind: 'monthly' as const, asOf: d(-8), generatedAt: fromEpoch(-8).toISOString(), expiresAt: fromEpoch(6).toISOString(), revokedAt: fromEpoch(-7).toISOString() },
    { id: id('report_run:northwind:latest'), kind: 'monthly' as const, asOf: d(-1), generatedAt: fromEpoch(-1).toISOString(), expiresAt: fromEpoch(13).toISOString(), revokedAt: null },
  ]
  for (const ex of reportExhibits) {
    const out = await generateReport(ownerActor, {
      id: ex.id,
      kind: ex.kind,
      lang: 'en',
      generatedBy: user('northwind-owner'),
      asOf: ex.asOf,
      generatedAt: ex.generatedAt,
      expiresAt: ex.expiresAt,
      revokedAt: ex.revokedAt,
    })
    if (out.status === 'blocked') log(`  register: report exhibit ${ex.id} blocked by the recon gate (${out.gate.month} · ${out.gate.worstDeltaPct?.toString() ?? 'unknown'}%) — not seeded`)
  }

  // ── the customer-visible audit chain (05 §2.9) ──
  const auditOnce = await sql<{ n: string }[]>`SELECT count(*)::text AS n FROM ops.audit_event WHERE tenant_id = ${northwind} AND action = 'register.commitment.verify'`
  if (auditOnce[0]?.n === '0') {
    for (const acc of TENANTS[0].accounts) {
      await writeAudit({ tenantId: northwind, actorUserId: user('northwind-owner'), actorRole: 'owner', action: 'register.source.connect', resource: `provider_account:${id(`provider_account:northwind:${acc.provider}`)}`, meta: { provider: acc.provider, outcome: 'ok' } })
    }
    await writeAudit({ tenantId: northwind, actorUserId: user('northwind-owner'), actorRole: 'owner', action: 'register.source.connect', resource: `connector_refusal:${refusalId}`, meta: { outcome: 'refused', reason: 'request_path_key', prefix: 'sk-ant-api03-' } })
    for (const c of TENANTS[0].commitments) {
      await writeAudit({ tenantId: northwind, actorUserId: user(c.enteredBy), actorRole: 'owner', action: 'register.commitment.save', resource: `commitment:${id(`commitment:northwind:${c.key}`)}`, meta: { outcome: 'ok', version: 1 } })
      if (c.verifiedBy) await writeAudit({ tenantId: northwind, actorUserId: user(c.verifiedBy), actorRole: 'trader', action: 'register.commitment.verify', resource: `commitment:${id(`commitment:northwind:${c.key}`)}`, meta: { outcome: 'ok' } })
    }
    await writeAudit({ tenantId: northwind, actorUserId: user('northwind-owner'), actorRole: 'owner', action: 'register.lease.review', resource: `commitment:${id('commitment:northwind:azure-ptu')}`, meta: { outcome: 'ok' } })
    await writeAudit({ tenantId: northwind, actorUserId: user('northwind-owner'), actorRole: 'owner', action: 'register.report.revoke', resource: `report_run:${id('report_run:northwind:revoked')}`, meta: { outcome: 'ok' } })
  }

  log('  register: sources, commitments, forecasts, spreads, lease rows, three report runs')
}

function sqlCall(commitmentId: string) {
  return dsql`select register.record_observed_bilateral(${commitmentId}::uuid)`
}
