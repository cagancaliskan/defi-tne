/* Compliance's scheduled work (ADR-17; `pnpm clock advance` runs due jobs in order).
   Registration with the runner (`lib/jobs/runner.ts`, P5-I) is that package's — this file
   does not import it, the same convention as `lib/jobs/desk.ts` (P5-B) and
   `lib/jobs/transfers.ts` (P5-E).

   NO JOB SWALLOWS ITS OWN FAILURE (debt register #37, Round 4 · Part 2). A read that fails
   throws: the runner (lib/jobs/runner.ts) records the `job_run` as failed with the error, where
   a `.catch(() => [])` used to report success having done nothing
   (tests/perimeter/swallowed-reads.test.ts).

     sanctions_delta     nightly re-screen of every active customer/provider org and its
                          UBOs via the `SanctionsScreen` adapter (08 §5). Since Round 4 · Part 3
                          (lane L4, ADR-0017 §3 decision 6) it is a RECONCILIATION against the
                          vendor's ongoing monitoring: Sumsub keeps one AML-only applicant per
                          subject under monitoring, and `screen` answers that applicant's current
                          state rather than screening afresh (adapters/real/identity/sumsub.ts); a
                          subject still under review is a `compliance.screen_request` that
                          `kyb_poll` completes (lib/identity/record.ts). Every hit
                          and near-miss is a `compliance.sanctions_screen` row in the
                          analyst's disposition queue; a HIT also pages the analyst
                          (`ops.internal_alert`, subject `sanctions_screen:<id>`) — it never
                          halts. A raw vendor hit is a candidate, not a finding: the halt is
                          the analyst's, on disposition, and only for that organisation
                          (lib/actions/compliance/sanctions.ts; SECURITY-R1 SEC-008, debt #36).
                          Re-screens only orgs with no screen in the last day, so a repeat run
                          inside the day is a no-op.
     kyb_expiry           `compliance.kyb_check.expires_at` past due (annual re-
                          verification, 08 §2.5) → `status='expired'`, and a
                          `compliance.sanction_event(step='observation')` note; listing
                          suspension itself belongs to the listing-lifecycle guards, which
                          read `core.tenant.kyb_tier`/`compliance.kyb_check.status` — this
                          job only closes the expired check.
     monthly_full_screen  once per rolling 30-day window per org, a non-delta full re-
                          screen (08 §2.5) — the same reconciliation, recorded even when clear.
     tm_rules             the transaction-monitoring scans of 08 §5 (debt register #18, Round 4 ·
                          Part 2). TM1 structuring (3+ amber listings in 7 days); TM3 new-entity
                          velocity (a young entity's large listing, or a first listing priced
                          above a multiple of its verified commitment's rate); TM4 payout
                          mismatch (payout accounts in two or more bank countries inside a
                          window, or an account changed near a large settlement); TM5 one buyer
                          over 70 % of a seller's 30-day volume; TM6 an attestation regressing on
                          a live listing, or a declared dispute or provider notice; TM7 a red
                          rejection (one alert per listing, auto-linked); TM8 two or more near
                          misses across an organisation and the parties connected to it; TM9 one
                          person's identity hash on three or more otherwise unrelated accounts.
                          Thresholds are content/facts.ts `tm.*` (corpus, or [EST] with a
                          source). ONE OPEN ALERT PER SUBJECT: a rule never opens a second alert
                          on an organisation that already has one open for it, and a disposed
                          alert is not raised again for the same evidence inside its window.
                          TM2 and TM10 stay gated (standardised market, guarantee).
     concentration        `compliance.concentration_snapshot` for the day: buyer/instrument/
                          quarter, amber-seller, contributor, pair, new-seller shares
                          (`domain/concentration`).
     halt_notices          CB4: an open halt with no `disclosed_to_members_at` four hours
                          after it opened gets the stamp now, and one audit row in the STAFF
                          chain. That is all it does: no member notice is sent — no outbox
                          row, no mail, and only compliance's own /compliance/halts reads
                          the column (T19; `halt.notice` in adapters/mock/templates.ts has
                          no caller). The stamp records that CB4's four hours ran out, not
                          that anyone was told.
     screen_review_sla    `compliance.screen_review` rows past `due_at` with no outcome →
                          `ops.internal_alert('sla_breach')`, once per review per day. */
import { fact } from '@/content/facts'
import { adapters } from '@/adapters'
import type { ScreenSubject } from '@/adapters/types'
import { clock } from '@/lib/clock'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asComplianceJob, raw, rows, type Tx } from '@/lib/queries/compliance/sql'
import { writeScreenOutcome } from '@/lib/identity/screen'
import { identitySource } from '@/lib/identity/vendor-ref'

export type ComplianceJobKind = 'sanctions_delta' | 'kyb_expiry' | 'monthly_full_screen' | 'tm_rules' | 'concentration' | 'halt_notices' | 'screen_review_sla'

export interface ComplianceJobSummary {
  kind: ComplianceJobKind
  at: string
  examined: number
  changed: number
  detail: Record<string, string | number | boolean | null>
}

function summary(kind: ComplianceJobKind, examined: number, changed: number, detail: ComplianceJobSummary['detail'] = {}): ComplianceJobSummary {
  return { kind, at: clock().iso(), examined, changed, detail }
}

/** The analyst's page for a sanctions hit a reconciliation found — once per organisation while a hit waits undisposed
 *  (SECURITY-R1 SEC-008, debt #36: a raw vendor hit is a candidate, never a halt; the alert names no organisation,
 *  because /desk/register-ops lists the pager to every te_staff role). Shared with lib/identity/record.ts, which
 *  completes the screens that waited (Round 4 · Part 3, L4). */
export async function pageSanctionsHit(tx: Tx, tenantId: string, screenId: string): Promise<boolean> {
  const waiting = await rows<{ id: string }>(
    tx,
    raw`select a.id::text from ops.internal_alert a
          join compliance.sanctions_screen s on a.subject_ref = 'sanctions_screen:' || s.id::text
         where a.title = 'sanctions_hit' and a.acknowledged_at is null
           and s.tenant_id = ${tenantId}::uuid and s.disposition is null
         limit 1`,
  )
  if (waiting.length > 0) return false
  await tx.execute(raw`
    insert into ops.internal_alert (severity, title, body, subject_ref)
    values (2, 'sanctions_hit',
            'A sanctions re-screen returned a hit. It waits for an analyst''s disposition on /compliance/sanctions; nothing is halted until then.',
            ${`sanctions_screen:${screenId}`})
  `)
  return true
}

export async function sanctionsDelta(): Promise<ComplianceJobSummary> {
  const a = await adapters()

  /* W2-L7 (DECISIONS-SPEC D10): a personal account's holder is re-screened as the PERSON — the
     legal name, nationality and date of birth from core.personal_identity (app_compliance reads
     it; this job runs as app_compliance) — as `subject_type = 'person'`, unlike an owner, whose
     name is never kept. A personal account with no identity on file yet is screened by its name
     as an organisation is, until it has one. */
  const orgs = await asComplianceJob((tx) =>
    rows<{ tenant_id: string; display_name: string; jurisdiction: string; person_name: string | null; nationality: string | null; dob: string | null }>(
      tx,
      raw`
        select t.id as tenant_id, t.display_name, t.jurisdiction,
               p.legal_name as person_name, p.nationality, p.date_of_birth::text as dob
          from core.tenant t
          left join core.personal_identity p on p.tenant_id = t.id and t.account_kind = 'personal'
         where t.org_type in ('customer', 'provider')
           and not exists (
             select 1 from compliance.sanctions_screen s
              where s.tenant_id = t.id and s.subject_type in ('org', 'person') and s.screened_at > ops.now() - interval '1 day'
           )
           and not exists (
             select 1 from compliance.screen_request r
              where r.tenant_id = t.id and r.subject_type in ('org', 'person') and r.completed_at is null
           )
      `,
    ),
  )

  let hits = 0
  let nearMisses = 0
  let alerts = 0
  let pending = 0
  const source = identitySource('SANCTIONS')
  for (const org of orgs) {
    const person = org.person_name !== null
    const subjects: ScreenSubject[] = person
      ? [{ name: org.person_name as string, country: org.nationality ?? org.jurisdiction, ...(org.dob ? { dob: org.dob } : {}), kind: 'person' }]
      : [{ name: org.display_name, country: org.jurisdiction, kind: 'entity' }]
    const subjectType = person ? 'person' : 'org'
    // The vendor's monitored answer for the subject, read OUTSIDE the transaction that records it.
    const outcome = await a.sanctions.screen(subjects, { reason: 'delta' })
    const written = await asComplianceJob(async (tx) => {
      const w = await writeScreenOutcome(
        tx,
        { tenantId: org.tenant_id, subjectType, subjectRef: person ? `person:${org.tenant_id}` : org.tenant_id, reason: 'delta' },
        outcome,
        source,
        { recordClear: false, deltaRun: true },
      )
      /* NEVER A HALT (SECURITY-R1 SEC-008; debt #36). A raw vendor hit is a candidate: it pages the analyst once per
         organisation while a hit waits undisposed, and names no organisation in the alert (/desk/register-ops lists
         the pager to every te_staff role). */
      const paged = w.hitIds[0] ? await pageSanctionsHit(tx, org.tenant_id, w.hitIds[0]) : false
      return { w, paged }
    })
    if (written.w.result === 'pending') pending++
    if (outcome.status === 'complete') {
      hits += outcome.hits.filter((h) => h.result === 'hit').length
      nearMisses += outcome.hits.filter((h) => h.result === 'near_miss').length
    }
    if (written.paged) alerts++
  }
  await writeAudit({ tenantId: null, actorUserId: null, action: 'compliance.jobs.sanctions_delta', meta: { examined: orgs.length, hits, nearMisses, alerts, pending } })
  return summary('sanctions_delta', orgs.length, hits + nearMisses, { hits, nearMisses, alerts, pending })
}

export async function kybExpiry(): Promise<ComplianceJobSummary> {
  const expired = await asComplianceJob((tx) =>
    rows<{ id: string; tenant_id: string }>(
      tx,
      raw`
        update compliance.kyb_check
           set status = 'expired'
         where status = 'cleared' and expires_at is not null and expires_at <= ops.now()
        returning id::text, tenant_id::text
      `,
    ),
  )
  let changed = 0
  for (const row of expired) {
    await asComplianceJob((tx) =>
      tx.execute(raw`
        insert into compliance.sanction_event (tenant_id, step, trigger)
        values (${row.tenant_id}::uuid, 'observation'::compliance.sanction_step, 'kyb_expired')
      `),
    )
    await writeAudit({ tenantId: row.tenant_id, actorUserId: null, action: 'compliance.jobs.kyb_expired', resource: `kyb_check:${row.id}` })
    changed++
  }
  return summary('kyb_expiry', expired.length, changed)
}

export async function monthlyFullScreen(): Promise<ComplianceJobSummary> {
  const a = await adapters()
  const due = await asComplianceJob((tx) =>
    rows<{ tenant_id: string; display_name: string; jurisdiction: string }>(
      tx,
      raw`
        select t.id as tenant_id, t.display_name, t.jurisdiction
          from core.tenant t
         where t.org_type in ('customer', 'provider')
           and not exists (
             select 1 from compliance.sanctions_screen s
              where s.tenant_id = t.id and s.subject_type = 'org' and s.delta_run = false and s.screened_at > ops.now() - interval '30 days'
           )
           and not exists (
             select 1 from compliance.screen_request r
              where r.tenant_id = t.id and r.subject_type = 'org' and r.completed_at is null
           )
      `,
    ),
  )
  let changed = 0
  let pending = 0
  const source = identitySource('SANCTIONS')
  for (const org of due) {
    const subjects: ScreenSubject[] = [{ name: org.display_name, country: org.jurisdiction, kind: 'entity' }]
    // The vendor's monitored answer, read outside the transaction; a clear is recorded too (the monthly window).
    const outcome = await a.sanctions.screen(subjects, { reason: 'monthly' })
    const w = await asComplianceJob(async (tx) => {
      const written = await writeScreenOutcome(tx, { tenantId: org.tenant_id, subjectType: 'org', subjectRef: org.tenant_id, reason: 'monthly' }, outcome, source, {
        recordClear: true,
        deltaRun: false,
      })
      if (written.hitIds[0]) await pageSanctionsHit(tx, org.tenant_id, written.hitIds[0])
      return written
    })
    if (w.result === 'pending') pending++
    else changed++
  }
  return summary('monthly_full_screen', due.length, changed, { pending })
}

/** One alert's evidence: what fired, as words and decimal strings — never a name. `key` is what
 *  the rule's dedupe compares (a listing, a buyer, an account …). */
type Evidence = Record<string, string | number | boolean | null>

const TM_SOURCE = '08 §5'

/** Raises one TM alert unless the organisation already has an OPEN alert for this rule (one open
 *  alert per subject), or an alert for the same `key` was opened inside `windowDays` (a disposed
 *  alert is not raised again on the same evidence). The check and the insert share a transaction. */
async function raiseTm(rule: TmRule, tenantId: string, key: string, windowDays: string, evidence: Evidence): Promise<boolean> {
  return asComplianceJob(async (tx) => {
    const held = await rows<{ id: string }>(
      tx,
      raw`select a.id::text from compliance.tm_alert a
           where a.rule = ${rule}::compliance.tm_rule and a.subject_tenant_id = ${tenantId}::uuid
             and (a.disposition is null
                  or (a.evidence ->> 'key' = ${key}::text and a.opened_at > ops.now() - make_interval(days => ${windowDays}::int)))
           limit 1`,
    )
    if (held.length > 0) return false
    await tx.execute(raw`
      insert into compliance.tm_alert (rule, subject_tenant_id, evidence)
      values (${rule}::compliance.tm_rule, ${tenantId}::uuid, ${JSON.stringify({ ...evidence, key, source: `${TM_SOURCE} ${rule}` })}::jsonb)
    `)
    return true
  })
}

type TmRule = 'TM3' | 'TM4' | 'TM5' | 'TM6' | 'TM8' | 'TM9'

/** TM3 · new-entity velocity: an entity younger than `tm.tm3.new_entity_days` listing more than
 *  `tm.tm3.new_entity_listing_usd` (units × committed rate; USD listings — a TRY listing has no
 *  USD figure on the row), or an entity's FIRST listing priced above `tm.tm3.first_listing_multiple`
 *  × the committed rate of the verified commitment it sells. Key: the listing. */
async function scanTm3(): Promise<number> {
  const days = fact('tm.tm3.new_entity_days').value
  const usd = fact('tm.tm3.new_entity_listing_usd').value
  const multiple = fact('tm.tm3.first_listing_multiple').value
  const found = await asComplianceJob((tx) =>
    rows<{ listing_id: string; tenant_id: string; reason: string; notional: string | null; listed_rate: string | null; attested_rate: string | null }>(
      tx,
      raw`
        select l.id::text as listing_id, l.tenant_id::text as tenant_id, 'new_entity_large_listing' as reason,
               (l.units * l.committed_rate)::text as notional, null::text as listed_rate, null::text as attested_rate
          from market.listing l
          join core.tenant t on t.id = l.tenant_id
         where t.org_type = 'customer'
           and t.created_at > ops.now() - make_interval(days => ${days}::int)
           and l.intake_at > ops.now() - make_interval(days => ${days}::int)
           and l.committed_rate_currency = 'USD'
           and l.units * l.committed_rate > ${usd}::numeric
        union all
        select l.id::text, l.tenant_id::text, 'first_listing_over_attested_rate',
               null::text, l.committed_rate::text, c.committed_rate::text
          from market.listing l
          join register.commitment c on c.id = l.commitment_id
         where c.verified_at is not null and c.committed_rate is not null
           and c.committed_rate_currency = l.committed_rate_currency
           and l.committed_rate > ${multiple}::numeric * c.committed_rate
           and l.intake_at > ops.now() - make_interval(days => ${days}::int)
           and not exists (select 1 from market.listing e where e.tenant_id = l.tenant_id and (e.intake_at, e.id) < (l.intake_at, l.id))
      `,
    ),
  )
  let raised = 0
  for (const r of found) {
    const evidence: Evidence = r.reason === 'new_entity_large_listing'
      ? { reason: r.reason, listing_id: r.listing_id, notional_usd: r.notional }
      : { reason: r.reason, listing_id: r.listing_id, listed_rate: r.listed_rate, attested_rate: r.attested_rate }
    if (await raiseTm('TM3', r.tenant_id, r.listing_id, days, evidence)) raised++
  }
  return raised
}

/** TM4 · payout mismatch, the two scans (the add-time holder/jurisdiction check is the payout
 *  actions' own, lib/actions/{onboarding,register}/payout.ts): payout accounts in two or more bank
 *  countries among those added inside `tm.tm4.jurisdiction_window_days` and those still active —
 *  at least one of them added inside the window; or an account that replaced another, added within
 *  `tm.tm4.change_window_days` of a settlement to that organisation of at least
 *  `tm.tm4.large_settlement_usd` (its USD reference, or its amount when it is in USD). */
async function scanTm4(): Promise<number> {
  const window = fact('tm.tm4.jurisdiction_window_days').value
  const near = fact('tm.tm4.change_window_days').value
  const large = fact('tm.tm4.large_settlement_usd').value
  const spanning = await asComplianceJob((tx) =>
    rows<{ tenant_id: string; countries: string }>(
      tx,
      raw`
        select a.tenant_id::text as tenant_id, string_agg(distinct a.bank_jurisdiction, ',' order by a.bank_jurisdiction) as countries
          from compliance.trusted_payout_account a
         where a.bank_jurisdiction is not null
           and (a.active or a.added_at > ops.now() - make_interval(days => ${window}::int))
         group by a.tenant_id
        having count(distinct a.bank_jurisdiction) >= 2
           and bool_or(a.added_at > ops.now() - make_interval(days => ${window}::int))
      `,
    ),
  )
  const changed = await asComplianceJob((tx) =>
    rows<{ tenant_id: string; account_id: string; settlement_id: string }>(
      tx,
      raw`
        select distinct on (a.id) a.tenant_id::text as tenant_id, a.id::text as account_id, s.id::text as settlement_id
          from compliance.trusted_payout_account a
          join market.settlement s on s.payee_tenant_id = a.tenant_id
         where a.added_at > ops.now() - make_interval(days => ${near}::int)
           and exists (select 1 from compliance.trusted_payout_account p where p.tenant_id = a.tenant_id and p.added_at < a.added_at)
           and s.funds_collected_at between a.added_at - make_interval(days => ${near}::int) and a.added_at + make_interval(days => ${near}::int)
           and abs(coalesce(s.usd_ref, case when s.currency = 'USD' then s.transfer_amount end)) >= ${large}::numeric
         order by a.id, s.funds_collected_at desc
      `,
    ),
  )
  let raised = 0
  for (const r of spanning) {
    if (await raiseTm('TM4', r.tenant_id, `countries:${r.countries}`, window, { reason: 'payout_jurisdictions', countries: r.countries })) raised++
  }
  for (const r of changed) {
    if (await raiseTm('TM4', r.tenant_id, `account:${r.account_id}`, near, { reason: 'payout_change_near_large_settlement', account_id: r.account_id, settlement_id: r.settlement_id })) raised++
  }
  return raised
}

/** TM5 · counterparty concentration: one buyer over `tm.tm5.buyer_share` of a seller's volume
 *  (matched units × the match price, per currency) over `tm.tm5.window_days`, once the seller has
 *  at least `tm.tm5.min_trades` trades in that currency — one trade is always one buyer's whole
 *  volume. Withdrawn, expired, refused, failed and refunded slices are not volume. Key: the buyer. */
async function scanTm5(): Promise<number> {
  const share = fact('tm.tm5.buyer_share').value
  const days = fact('tm.tm5.window_days').value
  const min = fact('tm.tm5.min_trades').value
  const found = await asComplianceJob((tx) =>
    rows<{ tenant_id: string; buyer_tenant_id: string; currency: string; share: string; trades: number }>(
      tx,
      raw`
        with v as (
          select m.tenant_id, m.buyer_tenant_id, m.price_currency as currency,
                 sum(s.units * m.price_per_unit) as notional, count(*) as n
            from market.match m
            join market.slice s on s.id = m.slice_id
           where m.matched_at > ops.now() - make_interval(days => ${days}::int)
             and s.state not in ('withdrawn', 'expired', 'refused', 'failed_execution', 'refunded')
           group by 1, 2, 3
        ), t as (
          select tenant_id, currency, sum(notional) as total, sum(n) as trades from v group by 1, 2
        )
        select v.tenant_id::text as tenant_id, v.buyer_tenant_id::text as buyer_tenant_id, v.currency,
               round(v.notional / t.total, 4)::text as share, t.trades::int as trades
          from v join t on t.tenant_id = v.tenant_id and t.currency = v.currency
         where t.trades >= ${min}::int and t.total > 0 and v.notional / t.total > ${share}::numeric
      `,
    ),
  )
  let raised = 0
  for (const r of found) {
    if (await raiseTm('TM5', r.tenant_id, `buyer:${r.buyer_tenant_id}`, days, { reason: 'buyer_concentration', buyer_tenant_id: r.buyer_tenant_id, currency: r.currency, share: r.share, trades: r.trades })) raised++
  }
  return raised
}

/** TM6 · chargeback-linked supply: on a live listing, the latest attestation poll failing after
 *  one that passed, or weakening from strong to weak; or the seller's provenance declaration
 *  answering that the capacity is NOT free of a dispute or provider notice. Key: the listing. */
async function scanTm6(): Promise<number> {
  const found = await asComplianceJob((tx) =>
    rows<{ listing_id: string; tenant_id: string; reason: string }>(
      tx,
      raw`
        select l.id::text as listing_id, l.tenant_id::text as tenant_id, 'attestation_regressed' as reason
          from market.listing l
          join lateral (select p.result, p.strength, p.polled_at from market.attestation_poll p
                         where p.listing_id = l.id order by p.polled_at desc limit 1) cur on true
          join lateral (select p.result, p.strength from market.attestation_poll p
                         where p.listing_id = l.id and p.polled_at < cur.polled_at order by p.polled_at desc limit 1) prev on true
         where l.state in ('attested', 'kyb_cleared', 'consent_precheck', 'listed')
           and ((prev.result = 'ok' and cur.result = 'fail') or (prev.strength = 'strong' and cur.strength = 'weak'))
        union all
        select l.id::text, l.tenant_id::text, 'dispute_declared'
          from market.listing l
          join compliance.provenance_declaration d on d.listing_id = l.id
         where l.state in ('attested', 'kyb_cleared', 'consent_precheck', 'listed')
           and not d.no_dispute
      `,
    ),
  )
  let raised = 0
  const window = fact('tm.repeat_after_days').value
  for (const r of found) {
    if (await raiseTm('TM6', r.tenant_id, `${r.reason}:${r.listing_id}`, window, { reason: r.reason, listing_id: r.listing_id })) raised++
  }
  return raised
}

/** TM8 · sanctions near-miss cluster: `tm.tm8.near_misses` or more distinct parties with a near
 *  miss inside `tm.tm8.window_days` across an organisation and the parties connected to it — its
 *  own owners, directors, banks and person, and the organisations that share a beneficial owner
 *  with it (`compliance.kyb_ubo.name_hash`) — at least one of them its own. Key: the window. */
async function scanTm8(): Promise<number> {
  const min = fact('tm.tm8.near_misses').value
  const days = fact('tm.tm8.window_days').value
  const found = await asComplianceJob((tx) =>
    rows<{ tenant_id: string; parties: number }>(
      tx,
      raw`
        with nm as (
          select distinct s.tenant_id, s.subject_type || ':' || s.subject_ref as party
            from compliance.sanctions_screen s
           where s.result = 'near_miss' and s.tenant_id is not null
             and s.screened_at > ops.now() - make_interval(days => ${days}::int)
        ), linked as (
          select n.tenant_id, n.tenant_id as other from (select distinct tenant_id from nm) n
          union
          select x.tenant_id, y.tenant_id
            from compliance.kyb_ubo x
            join compliance.kyb_ubo y on y.name_hash = x.name_hash and y.tenant_id <> x.tenant_id
           where x.tenant_id in (select tenant_id from nm)
        )
        select l.tenant_id::text as tenant_id, count(distinct nm.tenant_id::text || '|' || nm.party)::int as parties
          from linked l
          join nm on nm.tenant_id = l.other
         group by l.tenant_id
        having count(distinct nm.tenant_id::text || '|' || nm.party) >= ${min}::int
      `,
    ),
  )
  let raised = 0
  for (const r of found) {
    if (await raiseTm('TM8', r.tenant_id, 'near_miss_cluster', days, { reason: 'near_miss_cluster', parties: r.parties })) raised++
  }
  return raised
}

/** TM9 · identity reuse: one person's identity hash (`core.personal_identity.person_hash`, an HMAC
 *  — never a name) on `tm.tm9.accounts` or more accounts. The corpus names a device fingerprint or
 *  egress ASN; the app carries neither, and the person hash is the identity it does hold. Each
 *  account gets its own alert; the key is the hash's first sixteen characters, the evidence the
 *  count. */
async function scanTm9(): Promise<number> {
  const min = fact('tm.tm9.accounts').value
  const found = await asComplianceJob((tx) =>
    rows<{ tenant_id: string; key: string; accounts: number }>(
      tx,
      raw`
        select p.tenant_id::text as tenant_id, substr(p.person_hash, 1, 16) as key, x.n::int as accounts
          from core.personal_identity p
          join (select person_hash, count(distinct tenant_id) as n from core.personal_identity
                 where person_hash is not null group by person_hash having count(distinct tenant_id) >= ${min}::int) x
            on x.person_hash = p.person_hash
      `,
    ),
  )
  let raised = 0
  const window = fact('tm.repeat_after_days').value
  for (const r of found) {
    if (await raiseTm('TM9', r.tenant_id, `person:${r.key}`, window, { reason: 'identity_reuse', accounts: r.accounts })) raised++
  }
  return raised
}

/** The TM scans (header). TM1 and TM7 keep their own evidence shapes ({listings_7d}, {listing_id}):
 *  TM1 already opened one alert per subject; TM7 is one alert per red rejection, auto-linked to the
 *  case file as 08 §5 asks. A failed read throws, so `job_run` records the run as failed. */
export async function tmRules(): Promise<ComplianceJobSummary> {
  let tm1 = 0
  let tm7 = 0

  const structuring = await asComplianceJob((tx) =>
    rows<{ tenant_id: string; n: string }>(
      tx,
      raw`
        select tenant_id, count(*) as n
          from market.listing
         where screen_band = 'amber' and intake_at > ops.now() - interval '7 days'
         group by tenant_id
        having count(*) >= 3
      `,
    ),
  )
  for (const s of structuring) {
    const open = await asComplianceJob((tx) => rows<{ id: string }>(tx, raw`select id from compliance.tm_alert where rule = 'TM1' and subject_tenant_id = ${s.tenant_id}::uuid and disposition is null`))
    if (open.length > 0) continue
    await asComplianceJob((tx) =>
      tx.execute(raw`
        insert into compliance.tm_alert (rule, subject_tenant_id, evidence)
        values ('TM1'::compliance.tm_rule, ${s.tenant_id}::uuid, jsonb_build_object('listings_7d', ${s.n}::bigint))
      `),
    )
    tm1++
  }

  const redRejections = await asComplianceJob((tx) =>
    rows<{ id: string; tenant_id: string }>(
      tx,
      raw`
        select l.id, l.tenant_id
          from market.listing l
         where l.state = 'rejected' and l.screen_band = 'red' and l.exited_at > ops.now() - interval '1 day'
           and not exists (select 1 from compliance.tm_alert a where a.rule = 'TM7' and a.subject_tenant_id = l.tenant_id and a.evidence->>'listing_id' = l.id::text)
      `,
    ),
  )
  for (const r of redRejections) {
    await asComplianceJob((tx) =>
      tx.execute(raw`
        insert into compliance.tm_alert (rule, subject_tenant_id, evidence)
        values ('TM7'::compliance.tm_rule, ${r.tenant_id}::uuid, jsonb_build_object('listing_id', ${r.id}::text))
      `),
    )
    tm7++
  }

  const tm3 = await scanTm3()
  const tm4 = await scanTm4()
  const tm5 = await scanTm5()
  const tm6 = await scanTm6()
  const tm8 = await scanTm8()
  const tm9 = await scanTm9()
  const changed = tm1 + tm3 + tm4 + tm5 + tm6 + tm7 + tm8 + tm9
  return summary('tm_rules', structuring.length + redRejections.length, changed, {
    tm1, tm3, tm4, tm5, tm6, tm7, tm8, tm9,
    unevaluated: 'TM2 and TM10 are gated on the standardised market and the guarantee (08 §5)',
  })
}

/** Transaction-COUNT shares (not dollar-weighted), matching `domain/concentration`'s own
 *  basis (P3d's report: the corpus's worked examples read as count shares, not volume-
 *  weighted). Caps from `content/facts.ts`, the same numbers `domain/concentration`'s pure
 *  functions carry as literals — this job does not import that package's functions
 *  directly since they take a single share and return only pass/fail, not the share
 *  itself; the snapshot needs the share as a stored figure. */
export async function concentrationSnapshot(): Promise<ComplianceJobSummary> {
  const today = clock().today()
  const buyerCap = fact('concentration.buyer_max_share').value
  const pairCap = fact('concentration.pair_max_share').value

  const buyerRows = await asComplianceJob((tx) =>
    rows<{ tenant_id: string; instrument: string; share: string }>(
      tx,
      raw`
        select m.buyer_tenant_id as tenant_id, i.instrument::text as instrument,
               round(count(*) filter (where true)::numeric / nullif(count(*) over (partition by i.instrument), 0), 4)::text as share
          from market.match m
          join market.slice s on s.id = m.slice_id
          join market.listing l on l.id = s.listing_id
          join market.instrument_rule i on i.id = l.instrument_rule_id
         where date_trunc('quarter', m.matched_at) = date_trunc('quarter', ops.now())
         group by m.buyer_tenant_id, i.instrument
      `,
    ),
  )
  let changed = 0
  for (const r of buyerRows) {
    if (!r.share) continue
    await asComplianceJob((tx) =>
      tx.execute(raw`
        insert into compliance.concentration_snapshot (as_of, scope, subject_ref, share, cap, detail)
        values (${today}::date, 'buyer_instrument_quarter', ${`${r.tenant_id}:${r.instrument}`}, ${r.share}::numeric, ${buyerCap}::numeric, jsonb_build_object('tenantId', ${r.tenant_id}::text, 'instrument', ${r.instrument}::text))
        on conflict (as_of, scope, subject_ref) do update set share = excluded.share
      `),
    )
    changed++
  }

  const pairRows = await asComplianceJob((tx) =>
    rows<{ pair: string; share: string }>(
      tx,
      raw`
        select least(m.tenant_id, m.buyer_tenant_id)::text || ':' || greatest(m.tenant_id, m.buyer_tenant_id)::text as pair,
               round(count(*)::numeric / nullif((select count(*) from market.match where date_trunc('quarter', matched_at) = date_trunc('quarter', ops.now())), 0), 4)::text as share
          from market.match m
         where date_trunc('quarter', m.matched_at) = date_trunc('quarter', ops.now())
         group by pair
      `,
    ),
  )
  for (const r of pairRows) {
    if (!r.share) continue
    await asComplianceJob((tx) =>
      tx.execute(raw`
        insert into compliance.concentration_snapshot (as_of, scope, subject_ref, share, cap, detail)
        values (${today}::date, 'pair', ${r.pair}, ${r.share}::numeric, ${pairCap}::numeric, '{}'::jsonb)
        on conflict (as_of, scope, subject_ref) do update set share = excluded.share
      `),
    )
    changed++
  }

  return summary('concentration', buyerRows.length + pairRows.length, changed, { asOf: today })
}

/** The halt scopes whose `scope_ref` is an organisation's id (`seller`: that seller's payouts,
 *  lib/actions/transfers/core/settlement.ts — the sanctions disposition's halt,
 *  lib/actions/compliance/sanctions.ts; `settlement_run`: an officer's run halt, narrowed to one
 *  organisation when it carries a ref, SEC-008 lane L3). The others carry a provider, an
 *  instrument or nothing. */
const TENANT_SCOPED_HALTS: ReadonlySet<string> = new Set(['seller', 'settlement_run'])

/* WHICH CHAIN (Wave 0 round 2, verdict-0 #4). The row used to go into the HALTED
   ORGANISATION's own chain (`tenantId: h.scope_ref`), which that organisation reads at
   /register/audit. The one automatic organisation-scoped halt is the sanctions hit, so the
   row announced to the subject, by name, that a halt had been opened on it — the tipping
   off the UBO form had just been fixed for, arriving by a side door four hours later, and
   the one "disclosure" this job ever made. For every other scope the cast of a provider or
   instrument ref to uuid failed and the row was silently lost (`writeAudit` logs and
   returns null). Now every halt's row goes to the staff chain, which row-level security
   keeps from every tenant, and names the organisation in the detail instead. */
export async function haltNotices(): Promise<ComplianceJobSummary> {
  const due = await asComplianceJob((tx) =>
    rows<{ id: string; scope: string; scope_ref: string | null }>(
      tx,
      raw`
        select id, scope::text, scope_ref
          from ops.halt
         where restored_at is null and disclosed_to_members_at is null and halted_at <= ops.now() - interval '4 hours'
      `,
    ),
  )
  let changed = 0
  for (const h of due) {
    await asComplianceJob((tx) => tx.execute(raw`update ops.halt set disclosed_to_members_at = ops.now() where id = ${h.id}::uuid`))
    await writeAudit({
      tenantId: null,
      actorUserId: null,
      action: 'compliance.jobs.halt_disclosed',
      resource: `halt:${h.id}`,
      meta: { scope: h.scope, scopeRef: h.scope_ref, tenantId: TENANT_SCOPED_HALTS.has(h.scope) ? h.scope_ref : null },
    })
    changed++
  }
  return summary('halt_notices', due.length, changed)
}

export async function screenReviewSla(): Promise<ComplianceJobSummary> {
  const breached = await asComplianceJob((tx) =>
    rows<{ id: string; tenant_id: string; listing_id: string }>(
      tx,
      raw`select id, tenant_id, listing_id from compliance.screen_review where outcome is null and due_at < ops.now()`,
    ),
  )
  let changed = 0
  for (const r of breached) {
    const already = await asComplianceJob((tx) =>
      rows<{ id: string }>(tx, raw`select id::text from ops.internal_alert where subject_ref = ${r.id} and title = 'sla_breach' and acknowledged_at is null and paged_at::date = ${clock().today()}::date`),
    )
    if (already.length > 0) continue
    await asComplianceJob((tx) =>
      tx.execute(raw`
        insert into ops.internal_alert (severity, title, body, subject_ref)
        values (2, 'sla_breach', 'An amber-hold review has run past its four-business-hour SLA', ${r.id})
      `),
    )
    changed++
  }
  return summary('screen_review_sla', breached.length, changed)
}
