/* Commitments: the record, its revisions, and the three computed rows that hang off it.

   16 §4.4 is the shape — every term carries the clause it came from, and "unknown" is a
   legitimate answer where a guess is not. PRD §2.3 adds the economics; ADR-14 adds the
   attested `committed_rate` triplet that becomes an `observed_bilateral` market reference
   the moment a second human verifies the record. */
import type { TenantContext } from '@/lib/auth/session'
import { asRegisterTenant, one, raw, rows, toIso, toIsoDate, type Num, type Tx } from './sql'

export type ClauseRef = { documentId?: string | null; page?: number | null; quote?: string | null }

export type CommitmentRow = {
  id: string
  provider: string
  providerAccountId: string | null
  kind: string
  label: string
  amount: Num
  currency: string
  amountUsdRef: Num
  startsOn: string
  endsOn: string
  daysRemaining: number
  rollover: string
  modelLocked: boolean
  lockedModels: string[]
  minDrawPerPeriod: Num
  overageRateBasis: string | null
  trueUpRight: boolean | null
  earlyCancelTerms: string | null
  terminationFee: Num
  terminationFeeCurrency: string | null
  exchangeable: boolean
  finalExchangeUsed: boolean
  exchangePolicyCliff: string | null
  scopeChangeable: boolean | null
  portable: boolean | null
  parentCommitmentId: string | null
  dedicatedHardware: boolean
  promotional: boolean
  sourceDocumentId: string | null
  sourceDocumentSha256: string | null
  clauseRefs: Record<string, ClauseRef>
  committedRate: Num
  committedRateUnit: string | null
  committedRateCurrency: string | null
  economicStructure: string | null
  instrument: string | null
  region: string | null
  dataClass: string | null
  dataQuality: string
  verifiedBy: string | null
  verifiedByName: string | null
  verifiedAt: string | null
  version: number
  createdAt: string
  updatedAt: string
  /** Leaves roll up into the umbrella; only leaves count in the total (05 §2.4 ①). */
  leafCount: number
  /** The terms still "Not entered yet" (0206 `terms_pending`; plan F5, A3 W3-D1, §5.5), as
   *  stored. Empty for a record entered in full. Stored, never inferred: a defaulted `false`
   *  cannot say whether anyone chose it. Verification, the accounting review and selling wait
   *  while it is not empty (the database refuses them; the pages say so first). */
  termsPending: string[]
  /** 0213 (Round 4 · Part 3): the provider's own id for the commitment and its kind, both or neither. Optional in the
   *  type so a hand-built row in a test still compiles; the read always fills them. */
  providerCommitmentRef?: string | null
  providerCommitmentKind?: string | null
}

const COMMITMENT_COLUMNS = raw`
  c.id::text,
  c.provider::text                as provider,
  c.provider_account_id::text     as provider_account_id,
  c.kind::text                    as kind,
  c.label, c.amount::text as amount, c.currency, c.amount_usd_ref::text as amount_usd_ref,
  c.starts_on, c.ends_on,
  (c.ends_on - ops.today())       as days_remaining,
  c.rollover::text                as rollover,
  c.model_locked, c.locked_models, c.min_draw_per_period::text as min_draw_per_period, c.overage_rate_basis,
  c.true_up_right, c.early_cancel_terms, c.termination_fee::text as termination_fee, c.termination_fee_currency,
  c.exchangeable, c.final_exchange_used, c.exchange_policy_cliff, c.scope_changeable,
  c.portable, c.parent_commitment_id::text as parent_commitment_id, c.dedicated_hardware,
  c.promotional, c.source_document_id::text as source_document_id,
  d.sha256                        as source_document_sha256,
  c.clause_refs, c.committed_rate::text as committed_rate, c.committed_rate_unit, c.committed_rate_currency,
  c.economic_structure::text as economic_structure, c.instrument::text as instrument, c.region, c.data_class,
  c.data_quality::text            as data_quality,
  c.verified_by::text             as verified_by,
  register.member_name(c.verified_by) as verified_by_name,
  c.verified_at, c.version, c.created_at, c.updated_at,
  (select count(*) from register.commitment ch where ch.parent_commitment_id = c.id)::int as leaf_count,
  c.terms_pending,
  c.provider_commitment_ref, c.provider_commitment_kind
`

function mapCommitment(x: Record<string, unknown>): CommitmentRow {
  return {
    id: String(x.id),
    provider: String(x.provider),
    providerAccountId: (x.provider_account_id as string | null) ?? null,
    kind: String(x.kind),
    label: String(x.label),
    amount: (x.amount as Num) ?? null,
    currency: String(x.currency ?? 'USD'),
    amountUsdRef: (x.amount_usd_ref as Num) ?? null,
    startsOn: toIsoDate(x.starts_on as string | null) ?? '',
    endsOn: toIsoDate(x.ends_on as string | null) ?? '',
    daysRemaining: Number.parseInt(String(x.days_remaining ?? '0'), 10),
    rollover: String(x.rollover ?? 'unknown'),
    modelLocked: Boolean(x.model_locked),
    lockedModels: (x.locked_models as string[] | null) ?? [],
    minDrawPerPeriod: (x.min_draw_per_period as Num) ?? null,
    overageRateBasis: (x.overage_rate_basis as string | null) ?? null,
    trueUpRight: x.true_up_right === null || x.true_up_right === undefined ? null : Boolean(x.true_up_right),
    earlyCancelTerms: (x.early_cancel_terms as string | null) ?? null,
    terminationFee: (x.termination_fee as Num) ?? null,
    terminationFeeCurrency: (x.termination_fee_currency as string | null) ?? null,
    exchangeable: Boolean(x.exchangeable),
    finalExchangeUsed: Boolean(x.final_exchange_used),
    exchangePolicyCliff: toIsoDate(x.exchange_policy_cliff as string | null),
    scopeChangeable: x.scope_changeable === null || x.scope_changeable === undefined ? null : Boolean(x.scope_changeable),
    portable: x.portable === null || x.portable === undefined ? null : Boolean(x.portable),
    parentCommitmentId: (x.parent_commitment_id as string | null) ?? null,
    providerCommitmentRef: (x.provider_commitment_ref as string | null) ?? null,
    providerCommitmentKind: (x.provider_commitment_kind as string | null) ?? null,
    dedicatedHardware: Boolean(x.dedicated_hardware),
    promotional: Boolean(x.promotional),
    sourceDocumentId: (x.source_document_id as string | null) ?? null,
    sourceDocumentSha256: (x.source_document_sha256 as string | null) ?? null,
    clauseRefs: (x.clause_refs as Record<string, ClauseRef> | null) ?? {},
    committedRate: (x.committed_rate as Num) ?? null,
    committedRateUnit: (x.committed_rate_unit as string | null) ?? null,
    committedRateCurrency: (x.committed_rate_currency as string | null) ?? null,
    economicStructure: (x.economic_structure as string | null) ?? null,
    instrument: (x.instrument as string | null) ?? null,
    region: (x.region as string | null) ?? null,
    dataClass: (x.data_class as string | null) ?? null,
    dataQuality: String(x.data_quality ?? 'unverified'),
    verifiedBy: (x.verified_by as string | null) ?? null,
    verifiedByName: (x.verified_by_name as string | null) ?? null,
    verifiedAt: toIso(x.verified_at as string | null),
    version: Number.parseInt(String(x.version ?? '1'), 10),
    createdAt: toIso(x.created_at as string | null) ?? '',
    updatedAt: toIso(x.updated_at as string | null) ?? '',
    leafCount: Number.parseInt(String(x.leaf_count ?? '0'), 10),
    termsPending: Array.isArray(x.terms_pending) ? (x.terms_pending as unknown[]).map(String) : [],
  }
}

export async function listCommitments(ctx: TenantContext): Promise<CommitmentRow[]> {
  return asRegisterTenant(ctx, (tx) => listCommitmentsIn(tx))
}

/** How many commitments this organisation has entered (W2 Home's "Billing data" setup row: done
 *  once there is a source or a commitment). A count, in the tenant session — RLS decides. */
export async function countCommitments(ctx: TenantContext): Promise<number> {
  return asRegisterTenant(ctx, async (tx) => {
    const r = await one<{ n: number }>(tx, raw`select count(*)::int as n from register.commitment`)
    return r?.n ?? 0
  })
}

export async function listCommitmentsIn(tx: Tx): Promise<CommitmentRow[]> {
  const r = await rows<Record<string, unknown>>(
    tx,
    raw`select ${COMMITMENT_COLUMNS}
          from register.commitment c
          left join core.document d on d.id = c.source_document_id
         order by c.ends_on asc, c.label asc`,
  )
  return r.map(mapCommitment)
}

export async function commitmentById(ctx: TenantContext, id: string): Promise<CommitmentRow | null> {
  return asRegisterTenant(ctx, (tx) => commitmentByIdIn(tx, id))
}

export async function commitmentByIdIn(tx: Tx, id: string): Promise<CommitmentRow | null> {
  const x = await one<Record<string, unknown>>(
    tx,
    raw`select ${COMMITMENT_COLUMNS}
          from register.commitment c
          left join core.document d on d.id = c.source_document_id
         where c.id = ${id}::uuid`,
  )
  return x ? mapCommitment(x) : null
}

export type RevisionRow = { id: string; version: number; at: string; changedBy: string | null; changed: { field: string; before: string; after: string }[] }

/** 16 §4.4: every save is a revision, and the reader sees the diff rather than the blob.
 *  Version 0 is not a revision: 0033's `commitment_creation_revision` writes it to name the
 *  person who ENTERED the record, so the database can enforce "the person who verifies is not
 *  the person who entered it" on a record that has never been updated. It has no before/after
 *  diff to show, and a creation is not a change. */
export async function listRevisions(ctx: TenantContext, commitmentId: string): Promise<RevisionRow[]> {
  return asRegisterTenant(ctx, async (tx) => {
    const r = await rows<Record<string, unknown>>(
      tx,
      raw`select id::text, version, at, changed_by::text as changed_by, before, after
            from register.commitment_revision
           where commitment_id = ${commitmentId}::uuid and version > 0
           order by version desc`,
    )
    return r.map((x) => {
      const before = (x.before as Record<string, unknown> | null) ?? {}
      const after = (x.after as Record<string, unknown> | null) ?? {}
      const fields = new Set([...Object.keys(before), ...Object.keys(after)])
      const changed: { field: string; before: string; after: string }[] = []
      for (const f of [...fields].sort()) {
        if (f === 'version' || f === 'updated_at') continue
        const b = JSON.stringify(before[f] ?? null)
        const a = JSON.stringify(after[f] ?? null)
        if (b !== a) changed.push({ field: f, before: b, after: a })
      }
      return {
        id: String(x.id),
        version: Number.parseInt(String(x.version ?? '1'), 10),
        at: toIso(x.at as string | null) ?? '',
        changedBy: (x.changed_by as string | null) ?? null,
        changed,
      }
    })
  })
}

export type StepChangeRow = { id: string; effectiveOn: string; factor: Num; source: string; note: string | null }

export async function listStepChanges(ctx: TenantContext, commitmentId: string): Promise<StepChangeRow[]> {
  return asRegisterTenant(ctx, (tx) => listStepChangesIn(tx, commitmentId))
}

export async function listStepChangesIn(tx: Tx, commitmentId: string): Promise<StepChangeRow[]> {
  const r = await rows<Record<string, unknown>>(
    tx,
    raw`select id::text, effective_on, factor::text as factor, source, note
          from register.commitment_step_change
         where commitment_id = ${commitmentId}::uuid order by effective_on`,
  )
  return r.map((x) => ({
    id: String(x.id),
    effectiveOn: toIsoDate(x.effective_on as string | null) ?? '',
    factor: (x.factor as Num) ?? null,
    source: String(x.source),
    note: (x.note as string | null) ?? null,
  }))
}
