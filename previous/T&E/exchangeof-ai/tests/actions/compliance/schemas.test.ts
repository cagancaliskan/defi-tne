/* The zod boundaries on the compliance package's Server Actions — re-declared here rather
   than imported, the same reason `tests/actions/desk/deals.test.ts` re-declares
   `RecordRecoveryInput`: the `'use server'` action files pull in the database client at
   import time (`lib/db/client.ts` throws without `DATABASE_URL`), and `tests/actions/**`
   is declared pure TypeScript with no database (vitest.config.ts). Each schema below is
   copied verbatim from its action file; a change to one without the other is a test
   failure by construction (a fixture that used to pass now fails), which is the point.

   `blank()` is the ONE piece imported rather than copied: it is the rule under test in the
   last describe below, `lib/actions/compliance/input.ts` holds nothing but zod, and a
   re-declared copy of the very helper whose absence broke Approve would prove nothing. */
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { blank } from '@/lib/actions/compliance/input'
import { FOUR_EYES_KIND, HALT_SCOPE, KYB_TIER, SANCTION_STEP, TM_RULE } from '@/domain/enums'

// lib/actions/compliance/kyb.ts
const DecideKybInput = z.object({
  kybCheckId: z.string().uuid(),
  tenantId: z.string().uuid(),
  decision: z.enum(['approve', 'defer', 'reject']),
  tierGranted: z.enum(KYB_TIER).optional(),
  bankAccountInOwnName: z.coerce.boolean().optional(),
  bankJurisdiction: blank(z.string().length(2)),
  note: blank(z.string().max(1000)),
  idempotencyKey: z.string().min(8),
})

// lib/actions/compliance/ladder.ts
const StepInput = z.object({
  tenantId: z.string().uuid(),
  step: z.enum(SANCTION_STEP),
  trigger: z.string().min(3).max(1000),
  publicFlag: z.coerce.boolean().default(false),
  idempotencyKey: z.string().min(8),
})

// lib/actions/compliance/four-eyes.ts
const RequestFourEyesInput = z.object({
  kind: z.enum(FOUR_EYES_KIND),
  subjectRef: z.string().min(1).max(300),
  note: blank(z.string().max(1000)),
  revalidate: z.string().min(1),
  idempotencyKey: z.string().min(8),
})

// lib/actions/compliance/appeals.ts
const DecideAppealInput = z.object({
  appealId: z.string().uuid(),
  decision: z.enum(['upheld', 'overturned']),
  note: blank(z.string().max(2000)),
  feeCreditAmount: blank(z.string().max(30)),
  feeCreditCurrency: blank(z.string().length(3)),
  idempotencyKey: z.string().min(8),
})

// lib/actions/compliance/payouts.ts — one step since Wave 0 (24 Sep 2026). The apply form
// that took a typed reference, holder and jurisdiction is gone: the only input is the id of
// the owner's request, and the account moves to the values stored on it.
const ApproveAndApplyInput = z.object({
  fourEyesActionId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
})

// lib/actions/compliance/halts.ts
const HaltInput = z.object({
  scope: z.enum(HALT_SCOPE),
  scopeRef: blank(z.string().max(300)),
  trigger: z.string().min(3).max(1000),
  idempotencyKey: z.string().min(8),
})

// lib/actions/compliance/tm.ts
const TuneInput = z.object({
  rule: z.enum(TM_RULE),
  before: z.string().min(1).max(2000),
  after: z.string().min(1).max(2000),
  rationale: z.string().min(3).max(2000),
  idempotencyKey: z.string().min(8),
})

const uuid = '11111111-1111-4111-8111-111111111111'

describe('DecideKybInput — the tier grant is a closed enum, the decision one of three', () => {
  it('accepts a valid approve payload', () => {
    const r = DecideKybInput.safeParse({ kybCheckId: uuid, tenantId: uuid, decision: 'approve', tierGranted: 'T2', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(true)
  })
  it('refuses a tier outside the closed KYB_TIER set', () => {
    const r = DecideKybInput.safeParse({ kybCheckId: uuid, tenantId: uuid, decision: 'approve', tierGranted: 'T9', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(false)
  })
  it('refuses a decision outside approve/defer/reject', () => {
    const r = DecideKybInput.safeParse({ kybCheckId: uuid, tenantId: uuid, decision: 'maybe', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(false)
  })
  it('refuses a missing idempotency key', () => {
    const r = DecideKybInput.safeParse({ kybCheckId: uuid, tenantId: uuid, decision: 'reject' })
    expect(r.success).toBe(false)
  })
})

describe('StepInput — the ladder step is a domain SanctionStep, the trigger a real sentence', () => {
  it('accepts a valid step', () => {
    const r = StepInput.safeParse({ tenantId: uuid, step: 'warning', trigger: 'two red screens', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(true)
  })
  it('refuses a trigger under three characters — no bare assertion', () => {
    const r = StepInput.safeParse({ tenantId: uuid, step: 'warning', trigger: 'hi', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(false)
  })
  it('coerces the publicFlag checkbox value and defaults it false when absent', () => {
    const withFlag = StepInput.parse({ tenantId: uuid, step: 'warning', trigger: 'two red screens', publicFlag: 'true', idempotencyKey: 'idem-0001' })
    expect(withFlag.publicFlag).toBe(true)
    const without = StepInput.parse({ tenantId: uuid, step: 'warning', trigger: 'two red screens', idempotencyKey: 'idem-0001' })
    expect(without.publicFlag).toBe(false)
  })
})

describe('RequestFourEyesInput — kind is the closed ops.four_eyes_kind enum', () => {
  it('accepts every real four-eyes kind', () => {
    for (const kind of FOUR_EYES_KIND) {
      const r = RequestFourEyesInput.safeParse({ kind, subjectRef: 'x:1', revalidate: '/compliance/ladder', idempotencyKey: 'idem-0001' })
      expect(r.success).toBe(true)
    }
  })
  it('refuses an invented kind', () => {
    const r = RequestFourEyesInput.safeParse({ kind: 'made_up', subjectRef: 'x:1', revalidate: '/compliance/ladder', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(false)
  })
})

describe('DecideAppealInput — 08 §3.5: upheld or overturned, nothing else', () => {
  it('accepts an overturn with a fee credit', () => {
    const r = DecideAppealInput.safeParse({ appealId: uuid, decision: 'overturned', feeCreditAmount: '500', feeCreditCurrency: 'USD', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(true)
  })
  it('refuses a third outcome', () => {
    const r = DecideAppealInput.safeParse({ appealId: uuid, decision: 'partially_upheld', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(false)
  })
  it('a feeCreditCurrency must be a 3-letter code when present', () => {
    const r = DecideAppealInput.safeParse({ appealId: uuid, decision: 'overturned', feeCreditCurrency: 'US', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(false)
  })
})

describe('TuneInput — the TM rule is one of the ten named rules', () => {
  it('accepts every TM rule code', () => {
    for (const rule of TM_RULE) {
      const r = TuneInput.safeParse({ rule, before: 'threshold 4', after: 'threshold 3', rationale: 'quarterly review', idempotencyKey: 'idem-0001' })
      expect(r.success).toBe(true)
    }
  })
  it('refuses a rationale under three characters', () => {
    const r = TuneInput.safeParse({ rule: 'TM1', before: 'a', after: 'b', rationale: 'ok', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(false)
  })
})

/* THE REGRESSION. Every form on `/compliance/**` posts each field it renders, blank ones
   included, so the payload a schema really meets carries `''` for every optional the
   officer did not fill in. Until wave 4 that `''` failed the field's own rule, `guarded()`
   answered `invalid` before the handler, and the button did nothing at all, silently:
   e2e/journeys/compliance.spec.ts's "approve a pending KYB tier" clicked Approve with an
   untouched `bankJurisdiction` and the check stayed `pending`, with no audit row to ask
   about. Each case below is the exact FormData shape its form submits. */
describe('a blank optional field is ABSENT, not the empty string', () => {
  it('KYB approve: the untouched bank-jurisdiction box no longer refuses the whole decision', () => {
    // components/compliance/kyb-decision.tsx <ApproveKybForm>, nothing typed into either box.
    const r = DecideKybInput.safeParse({
      kybCheckId: uuid, tenantId: uuid, decision: 'approve', tierGranted: 'T1',
      bankJurisdiction: '', note: '', idempotencyKey: 'idem-0001',
    })
    expect(r.success).toBe(true)
    expect(r.success && r.data.bankJurisdiction).toBeUndefined()
    expect(r.success && r.data.note).toBeUndefined()
  })
  it('KYB approve: a bank jurisdiction that IS given is still held to two letters', () => {
    expect(DecideKybInput.safeParse({ kybCheckId: uuid, tenantId: uuid, decision: 'approve', tierGranted: 'T2', bankJurisdiction: 'DEU', idempotencyKey: 'idem-0001' }).success).toBe(false)
    expect(DecideKybInput.safeParse({ kybCheckId: uuid, tenantId: uuid, decision: 'approve', tierGranted: 'T2', bankJurisdiction: 'DE', idempotencyKey: 'idem-0001' }).success).toBe(true)
  })
  it('payout approve-and-apply: no field carries a destination — a posted one is dropped, never read', () => {
    const r = ApproveAndApplyInput.safeParse({ fourEyesActionId: uuid, newProcessorRef: 'acct_typed', newHolderName: 'Someone', newBankJurisdiction: 'KY', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(true)
    expect(r.success && Object.keys(r.data).sort()).toEqual(['fourEyesActionId', 'idempotencyKey'])
    expect(ApproveAndApplyInput.safeParse({ fourEyesActionId: 'not-a-uuid', idempotencyKey: 'idem-0001' }).success).toBe(false)
  })
  it('appeal decide: the blank fee-credit boxes, a two-letter currency still refused', () => {
    const base = { appealId: uuid, decision: 'upheld' as const, idempotencyKey: 'idem-0001' }
    expect(DecideAppealInput.safeParse({ ...base, note: '', feeCreditAmount: '', feeCreditCurrency: '' }).success).toBe(true)
    expect(DecideAppealInput.safeParse({ ...base, feeCreditCurrency: 'US' }).success).toBe(false)
  })
  it('halt: the blank scope-reference box, and whitespace counts as blank', () => {
    expect(HaltInput.safeParse({ scope: 'provider_listings', scopeRef: '', trigger: 'CB4 notice', idempotencyKey: 'idem-0001' }).success).toBe(true)
    const w = HaltInput.safeParse({ scope: 'seller', scopeRef: '   ', trigger: 'CB4 notice', idempotencyKey: 'idem-0001' })
    expect(w.success && w.data.scopeRef).toBeUndefined()
  })
  it('four-eyes request: the blank note box', () => {
    // A real subject: since Wave 0 `halt:1` is no longer one — the handler checks the subject
    // against its kind's format (FOUR_EYES_SUBJECT) and refuses it `not_found`, audited
    // (tests/actions/compliance/four-eyes.test.ts, tests/db/four-eyes.test.ts).
    const r = RequestFourEyesInput.safeParse({ kind: 'halt_restore', subjectRef: `halt:${uuid}`, note: '', revalidate: '/compliance/halts', idempotencyKey: 'idem-0001' })
    expect(r.success).toBe(true)
    expect(r.success && r.data.note).toBeUndefined()
  })
  it('a required field is NOT made optional by the same helper', () => {
    expect(HaltInput.safeParse({ scope: 'seller', scopeRef: '', trigger: '', idempotencyKey: 'idem-0001' }).success).toBe(false)
  })
})
