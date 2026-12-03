/* The terms check's perimeter, read from the source (DECISIONS-SPEC D8, J24, J36, §2.6; W2-L6).
   The database half is tests/db/assisted-verification.test.ts; the actions' is
   tests/actions/{register,compliance}/terms-check.test.ts. This holds the wiring:

     1. To do (where a terms check opens, since W6-R) gates before it reads, and the sheet reads
        only through the registered belt reads;
     2. the Order Form handler gates first, reads through the belt (audited, open requests only),
        and answers `no-store` and `attachment` — never inline;
     3. J36: what the checker reads is the terms, the party and the Order Form — the detail read
        selects no attestation, billing, usage or poll data, and returns exactly those keys;
        SECURITY-R2 SEC2-007: the terms are EVERY `VERIFIABLE_TERMS` row (the one list verify mode
        draws), the instrument the provider's; SEC2-022/023: the party as asked, the tier and the
        earlier decisions; the confirm refuses until THIS person opened THIS request's Order Form;
     4. one place to ask (J24): only the commitment page's <AskUsToCheck> posts the request;
     5. only compliance's action files the assisted reference, and only the owner's-vs-finance
        question decides who signs off an accounting check (J17), on the page and in the action;
     6. the service level is a fact that is not final (founder Q-F4), never a digit in copy. */
import { describe, expect, it, vi } from 'vitest'

import { code, read, repoFiles } from '../helpers/perimeter'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({ getSession: async () => null, NotPermitted: class NotPermitted extends Error {}, NotSignedIn: class NotSignedIn extends Error {} }))
const tx = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], audited: [] as { action: string; meta?: Record<string, unknown>; required?: boolean }[] }))
vi.mock('@/lib/db/withSession', () => ({
  DB_ROLE_BY_ORG_TYPE: { customer: 'app_tenant', provider: 'app_tenant', te_staff: 'app_staff', benchmark_admin: 'app_index', regulator_readonly: 'app_regulator' },
  withStaff: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({ execute: async () => tx.rows }),
  withSession: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({ execute: async () => tx.rows }),
  withRegulator: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({ execute: async () => tx.rows }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown>; required?: boolean }) => {
    tx.audited.push(i)
    return 'audit-1'
  },
}))

/* W6-R (26 Sep 2026): /compliance/terms retired into To do (`RETIRED`, V14) — a terms check is an
   item sheet over `/compliance` (`?sheet=terms&id=`), and its old page and <TermsCheckSheet> went.
   The page is To do: it gates before it parses the sheet, and the sheet reads through the one body
   (`termsCheckView`), which reads through the registered belt reads. */
const PAGE = 'app/[locale]/(staff)/compliance/page.tsx'
const SHEET = 'app/[locale]/(staff)/compliance/_sheets/terms.tsx'
const BODY = 'components/compliance/terms-check-body.tsx'
const HANDLER = 'app/[locale]/(staff)/compliance/terms/[id]/order-form/route.ts'
const QUERY = 'lib/queries/compliance/terms-check.ts'

describe('a terms check over To do, and its Order Form handler, gate first', () => {
  it('To do calls areaGate before it opens any sheet, and the terms sheet reads only through the body', () => {
    const src = code(PAGE)
    const gate = src.indexOf('areaGate(')
    expect(gate).toBeGreaterThan(-1)
    expect(gate).toBeLessThan(src.indexOf('parseComplianceSheet('))
    const sheet = code(SHEET)
    expect(sheet).toMatch(/termsCheckView\(/)
    for (const f of [src, sheet, code(BODY)]) expect(f).not.toMatch(/withStaff|asCompliance|readAsCompliance|raw`/)
  })

  it('the handler gates, then reads through the belt, and serves an attachment nobody caches', () => {
    const src = code(HANDLER)
    const gate = src.indexOf('areaRefusedInHandler(session, routes.compliance.termsOrderForm(id))')
    expect(gate).toBeGreaterThan(-1)
    expect(gate).toBeLessThan(src.indexOf('termsCheckOrderForm(session, id)'))
    expect(src.indexOf('termsCheckOrderForm(session, id)')).toBeLessThan(src.indexOf('blobs.get('))
    expect(src).toMatch(/'Cache-Control': 'no-store'/)
    expect(src).toMatch(/'Content-Disposition': `attachment;/)
    expect(src).not.toMatch(/inline/)
  })
})

describe('J36 — the checker reads the terms, the party and the Order Form, and nothing else', () => {
  it('the detail read selects no attestation, billing, usage or poll data', () => {
    const src = code(QUERY)
    for (const word of ['attestation', 'usage_line', 'billing', 'billed', 'attestation_poll', 'consumption', 'provider_account', 'forecast']) {
      expect(src, word).not.toMatch(new RegExp(word, 'i'))
    }
  })

  it('returns exactly the terms, the party and the document — and audits the read, required', async () => {
    const { termsCheckDetail } = await import('@/lib/queries/compliance/terms-check')
    const { SELL_TERMS } = await import('@/domain/register/terms')
    tx.rows = [
      {
        id: '33333333-3333-4333-8333-333333333333', commitment_id: 'c', tenant_id: 't', label: 'L', org_name: 'Demir Yazılım', requested_at: '2026-09-14T09:00:00Z',
        provider: 'anthropic', kind: 'spend_minimum', amount: '250000', currency: 'USD', committed_rate: '12.5', committed_rate_unit: 'per_mtok',
        committed_rate_currency: 'USD', economic_structure: 'take_or_pay', starts_on: '2026-01-01', ends_on: '2027-12-31', source_document_id: 'd',
        version: 4, rollover: 'forfeit', model_locked: true, locked_models: ['claude-opus'], instrument: 'anthropic_pt', region: 'global', data_class: 'D2',
        clause_refs: { amount: { page: 1, quote: 'USD 250,000', document_id: 'd' }, committed_rate: { page: 2, quote: 'USD 12.50 per MTok', document_id: 'd' }, model_locked: { unknown: true } }, terms_pending: [],
        party_name: 'Demir Yazılım A.Ş.', kyb_tier: 'T2',
      },
    ]
    const session = { userId: 'u', role: 'compliance', orgType: 'te_staff', organizationId: 's', ip: null, impersonatedBy: null, grants: [] } as never
    const d = await termsCheckDetail(session, '33333333-3333-4333-8333-333333333333')
    expect(Object.keys(d!).sort()).toEqual(['commitmentId', 'commitmentLabel', 'decisions', 'kind', 'kybTier', 'orderFormDocumentId', 'orgName', 'party', 'provider', 'requestId', 'requestedAt', 'terms'].sort())
    expect(Object.keys(d!.terms).sort()).toEqual(['all', 'amount', 'committedRate', 'committedRateCurrency', 'committedRateUnit', 'currency', 'economicStructure', 'endsOn', 'kind', 'provider', 'startsOn'].sort())
    // Stage 5 (item 3): the checker compares the sell terms only — the `VERIFIABLE_TERMS` rows of
    // `SELL_TERMS`, in that order; nothing else is read or listed.
    expect(d!.terms.all.map((t) => t.key)).toEqual([...SELL_TERMS])
    for (const t of d!.terms.all) expect(Object.keys(t).every((k) => ['key', 'group', 'kind', 'label', 'value', 'unit', 'currency', 'models', 'pending', 'clause'].includes(k)), t.key).toBe(true)
    expect(d!.terms.all.find((t) => t.key === 'committed_rate')?.clause).toEqual({ page: 2, quote: 'USD 12.50 per MTok', unknown: false })
    expect(d!.terms.all.find((t) => t.key === 'model_locked')?.clause).toEqual({ page: null, quote: null, unknown: true })
    expect(d!.terms.all.find((t) => t.key === 'amount')).toBeUndefined()
    expect(d!.terms.all.find((t) => t.key === 'model_locked')).toMatchObject({ value: true, models: ['claude-opus'] })
    // SEC2-023: the party is the name the request was asked under, and the tier travels with it.
    expect(d!.party).toBe('Demir Yazılım A.Ş.')
    expect(d!.kybTier).toBe('T2')
    expect(tx.audited).toContainEqual(expect.objectContaining({ action: 'register.terms_check.read', required: true, meta: expect.objectContaining({ what: 'detail' }) }))
    // A seat without the case read is refused before any transaction — never answered empty.
    await expect(termsCheckDetail({ ...(session as object), role: 'desk' } as never, '33333333-3333-4333-8333-333333333333')).rejects.toMatchObject({ code: 'read_refused' })
  })

  it('SEC2-007: the one list, and the provider\'s instrument — never the column', () => {
    const src = code(QUERY)
    expect(src).toMatch(/import \{[^}]*\bVERIFIABLE_TERMS\b[^}]*\} from '@\/domain\/register\/terms'/)
    expect(src).toMatch(/register\.instrument_for_provider\(c\.provider\)::text as instrument/)
    expect(src).not.toMatch(/c\.instrument\b/)
  })

  it('SEC2-007 / N-11: nobody verifies without opening the Order Form — the confirm and the colleague path', () => {
    const confirm = code('lib/actions/compliance/terms-check.ts')
    expect(confirm.indexOf("throw new Refused('order_form_not_opened')")).toBeGreaterThan(-1)
    expect(confirm.indexOf("throw new Refused('order_form_not_opened')")).toBeLessThan(confirm.indexOf("update register.commitment set data_quality = 'verified'"))
    expect(confirm).toMatch(/a\.action = 'register\.terms_check\.read'/)
    const standing = code('lib/queries/register/terms-check.ts')
    expect(standing).toMatch(/a\.action = 'register\.document\.read' and a\.resource_type = 'commitment'/)
    expect(standing).toMatch(/opts\.atSubmit && !f\.orderFormOpened\) return 'order_form_not_opened'/)
    expect(code('lib/actions/register/commitments.ts')).toMatch(/verifyRefusalOf\(facts, \{ holdsVerb: true, tier: tenant\.kybTier \}, \{ atSubmit: true \}\)/)
  })

  it('a request that is not open (the SQL asks `state = open`) answers nothing — detail or Order Form — and audits nothing', async () => {
    const { termsCheckDetail, termsCheckOrderForm } = await import('@/lib/queries/compliance/terms-check')
    expect(code(QUERY).match(/r\.state = 'open'/g)?.length).toBe(3)
    tx.rows = []
    tx.audited.length = 0
    const session = { userId: 'u', role: 'compliance', orgType: 'te_staff', organizationId: 's', ip: null, impersonatedBy: null, grants: [] } as never
    expect(await termsCheckDetail(session, '33333333-3333-4333-8333-333333333333')).toBeNull()
    expect(await termsCheckOrderForm(session, '33333333-3333-4333-8333-333333333333')).toBeNull()
    expect(await termsCheckOrderForm(session, 'not-a-uuid')).toBeNull()
    expect(tx.audited).toEqual([])
  })
})

describe('one place to ask; one door to the reference; one question for the sign-off', () => {
  const files = repoFiles(['app', 'components', 'lib'])

  it('only <AskUsToCheck> posts requestTermsCheckAction, and only the commitment page draws it (J24)', () => {
    const posters = files.filter((f) => /\brequestTermsCheckAction\b/.test(code(f)) && !f.startsWith('lib/actions/'))
    expect(posters).toEqual(['components/register/ask-us-to-check.tsx'])
    const drawers = files.filter((f) => /<AskUsToCheck\b/.test(code(f)))
    expect(drawers).toEqual(['app/[locale]/(customer)/register/commitments/[id]/page.tsx'])
  })

  it('only compliance’s action files the assisted reference', () => {
    const callers = files.filter((f) => /record_observed_bilateral_assisted/.test(code(f)))
    expect(callers).toEqual(['lib/actions/compliance/terms-check.ts'])
  })

  // /register/lease is Commitments' accounting view since B1-R (W3): the question moved with it.
  it('the lease action and the accounting view ask the same question (J17)', () => {
    expect(code('lib/actions/register/lease.ts')).toMatch(/mayReviewLease\(tenant\.role, true, reviewers\)/)
    expect(code('lib/actions/register/lease.ts')).toMatch(/new Refused\('finance_reviews'/)
    expect(code('app/[locale]/(customer)/register/commitments/page.tsx')).toMatch(/mayReviewLease\(tenant\.role, holdsReview, reviewers\)/)
  })
})

describe('the service level is a fact, not final, never a digit in copy', () => {
  it('terms_check.sla_business_days is an open founder input, rendered as one', async () => {
    const { fact, factFigure } = await import('@/content/facts')
    const f = fact('terms_check.sla_business_days')
    expect(f.tag).toBe('EST')
    expect(f.founderInput).toBe(true)
    expect(factFigure('terms_check.sla_business_days', '2026-09-14T09:00:00.000Z').founderInput).toBe(true)
    const page = read('app/[locale]/(customer)/register/commitments/[id]/page.tsx')
    expect(page).toMatch(/fact\('terms_check\.sla_business_days'\)/)
    expect(page).toMatch(/<NotFinal /)
  })
})
