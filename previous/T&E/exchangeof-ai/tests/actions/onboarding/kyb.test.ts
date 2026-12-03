/* `lib/actions/onboarding/kyb.ts` — onboarding step 2: submit a tier, add a beneficial owner.

   THE DEFECT THIS PINS (G3, Wave 0, 24 Sep 2026). Adding an owner screens them against the
   sanctions and PEP lists, and the action used to answer `ubo_clear` or `ubo_flagged`
   according to the result — which the form then printed to the applicant as "No match" or
   "Possible match". Telling the person who has just typed an owner's name that the name hit
   a sanctions list is tipping off.

   AND THE ONE AFTER IT (Wave 0 round 2, verdict-0 #2). The answer was fixed, but the add was
   audited into the APPLICANT'S OWN chain as `{ result, pep, country }`. /register/audit and
   its CSV print every row's hash, the hash commits to the detail, and hashing the three
   possible results against it recovered `hit`. The result now goes to the staff chain.

   What is asserted here:
     1. A clear, a near miss and a hit all answer the SAME ActionState, `ok('ubo_added')` —
        byte for byte, so no field of the answer (code, ref, anything added later) can tell
        them apart. The idempotency cache stores this value, so a replay is covered too.
     2. The screen still RUNS and is still RECORDED: the `compliance.sanctions_screen` insert
        carries the real result, and the owner row points at it. Hiding the answer must not
        become skipping the check.
     3. The applicant's chain (`tenantId` = the organisation) gets the same rows with the same
        detail for all three, and none carries a screening field; the result is kept for
        compliance in exactly one staff-chain row (`tenantId: null`) that names the
        organisation.
     4. An untouched form states nothing (verdict-1 #8): the bank questions left on their
        blank option are stored as NULL, not as "yes" and not as the first country, and an
        owner whose PEP question was not answered is refused as invalid rather than recorded
        as not politically exposed. The owner's country opens on the blank too (verdict2-1 #8).
     5. The check is the session's own organisation's (Wave 0 round 3, verdict2-0 #5). Adding
        an owner and running liveness wrote as staff, past row-level security, against any
        `kybCheckId` posted — so another organisation's case gained an owner and a screen, or
        was stamped live. Both now read the check with the session's tenant, and a check that is
        not found there is `not_found` — the same answer for somebody else's case and for no
        case at all — with nothing screened, inserted or stamped.

     6. SECURITY-R2 SEC2-033 (26 Sep 2026): the video check is bound to THIS check, and only for a
        PENDING check of this organisation; a decided one is `not_found` and nothing is stamped.

     7. Round 4 · Part 3 (lane L4, 12 Oct 2026): the screen is the SanctionsScreen ADAPTER's, never
        a substring of the name (`screenOf()` is gone) — a hit, a near miss, a clear and a screen
        the vendor has not answered yet (`pending` → a `screen_request` naming the owner row) all
        answer the same; the submit opens the vendor's case AFTER the check is written; and
        `runLivenessAction` is the J32 consent tick alone — it stamps the consent and starts
        nothing (the door `/go/liveness` starts the vendor's session; lib/identity/doors.ts).

   No database: the SQL seam is faked the way tests/actions/auth/waitlist.test.ts fakes it,
   and each statement is recognised by its own text. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Role } from '@/lib/auth/roles'

type Statement = { text: string; values: unknown[] }

type Audited = { tenantId: string | null; action: string; resource?: string; meta?: Record<string, unknown> }
const audited: Audited[] = []
const statements: Statement[] = []
/** SEC2-033: the video sessions the adapter was asked to start, and whether the check is decided. */
const live = vi.hoisted(() => ({ started: [] as Record<string, unknown>[], decided: false, screened: [] as { name: string }[], opened: [] as string[] }))

const session = {
  sessionId: 's1',
  userId: '11111111-1111-4111-8111-111111111111',
  name: 'Dana Whitfield',
  email: 'northwind-owner@northwind.example',
  status: 'active' as const,
  locale: 'en' as const,
  organizationId: '22222222-2222-4222-8222-222222222222',
  organizationName: 'Northwind Systems',
  role: 'owner' as Role,
  orgType: 'customer' as const,
  kybTier: 'T1' as const,
  memberships: [],
  impersonatedBy: null,
  ip: '203.0.113.7',
}

class NotSignedIn extends Error {
  constructor() {
    super('not_signed_in')
    this.name = 'NotSignedIn'
  }
}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = 'NotPermitted'
    this.code = code
  }
}

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => session,
  getSession: async () => session,
}))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: Audited) => {
    audited.push({ tenantId: input.tenantId, action: input.action, resource: input.resource, meta: input.meta })
    return 'audit-1'
  },
}))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('tests/actions: no database in this suite') },
  authSql: () => { throw new Error('tests/actions: no database in this suite') },
  migratorSql: () => { throw new Error('tests/actions: no database in this suite') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?'), values }),
  rows: async (_tx: unknown, q: Statement) => {
    statements.push(q)
    if (q.text.includes('insert into compliance.sanctions_screen')) return [{ id: '66666666-6666-4666-8666-666666666666' }]
    if (q.text.includes('insert into compliance.kyb_ubo')) return [{ id: 'ubo-1' }]
    if (q.text.includes('insert into compliance.screen_request')) return [{ id: 'request-1' }]
    if (q.text.includes("registered_address->>'line1'")) return [{ line1: '1 Canal Street' }]
    if (q.text.includes('insert into compliance.kyb_check')) return [{ id: KYB_CHECK }]
    // The tenant-bound read of the check (addUbo, failed liveness) and the tenant-bound
    // stamp (passed liveness): a row only for THIS organisation's own check.
    if (
      q.text.includes('from compliance.kyb_check where id') ||
      q.text.includes('update compliance.kyb_check set video_liveness_at') ||
      q.text.includes('update compliance.kyb_check set liveness_consent_at')
    ) {
      // The check's id and the tenant are the statement's last two values; a decided check is
      // found by nothing that asks for a pending one (SEC2-033).
      const [id, tenant] = q.values.slice(-2)
      if (live.decided && q.text.includes("status = 'pending'")) return []
      return id === KYB_CHECK && tenant === session.organizationId ? [{ id: KYB_CHECK }] : []
    }
    return []
  },
  asStaff: async <T>(_actor: string | null, fn: (tx: unknown) => Promise<T>) =>
    fn({ execute: async (q: Statement) => { statements.push(q) } }),
  readOrNull: async <T>(_label: string, fn: () => Promise<T>) => fn(),
  isMissingSchemaObject: () => false,
  isNotGranted: () => false,
  toIso: (v: unknown) => (v == null ? null : String(v)),
}))

vi.mock('@/lib/auth/server', () => ({ appUrl: () => 'http://localhost:3000', auth: {} }))

// The adapters, by the mock's own rules: the screen hits on `SANCTIONED`, near-misses on `SANCTION-NEAR` and waits on
// `SCREEN-PENDING` (adapters/mock/rules.ts); a video session started here would be a defect (the door starts it).
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    sanctions: {
      screen: async (subjects: { name: string; country: string }[]) => {
        live.screened.push(...subjects)
        const name = subjects[0]!.name.toUpperCase()
        if (name.includes('SCREEN-PENDING')) return { status: 'pending', caseRef: 'scr_1' }
        const result = name.includes('SANCTION-NEAR') ? 'near_miss' : name.includes('SANCTIONED') ? 'hit' : null
        const hits = result ? [{ subject: subjects[0], list: 'OFAC', matchScore: { toString: () => (result === 'hit' ? '1.0000' : '0.8000') }, result }] : []
        return { status: 'complete', hits, screenedAt: '2026-09-25T09:00:00.000Z', listVersion: 'v1' }
      },
    },
    liveness: {
      start: async (subject: { name: string }) => {
        live.started.push(subject)
        return { sessionId: 'live-1', hostedUrl: '/en/dev/mock-hosted/liveness?ref=live-1' }
      },
    },
  }),
}))
// The vendor's case is opened after the check is written (lib/identity/applicant.ts, its own tests).
vi.mock('@/lib/identity/applicant', () => ({
  openApplicant: async (_s: unknown, _t: string, checkId: string) => {
    live.opened.push(checkId)
    return { caseId: 'case-1' }
  },
}))

const KYB_CHECK = '77777777-7777-4777-8777-777777777777'

/** Another organisation's check — real, but not this session's. */
const FOREIGN_CHECK = '88888888-8888-4888-8888-888888888888'
/** A check that exists nowhere. */
const NO_CHECK = '99999999-9999-4999-8999-999999999999'

const { addUboAction, runLivenessAction, submitKybTierAction } = await import('@/lib/actions/onboarding/kyb')

/** Exactly what `<UboForm>` posts. The mock screen hits on `SANCTIONED` and near-misses on
 *  `SANCTION-NEAR` (adapters/mock/rules.ts). */
function addOwner(name: string, over: Record<string, string> = {}): FormData {
  const f = new FormData()
  const fields: Record<string, string> = {
    kybCheckId: KYB_CHECK,
    name,
    sharePct: '30',
    country: 'GB',
    pep: 'no',
    idempotencyKey: `ubo-${name.replace(/\W/g, '-').toLowerCase()}`,
    locale: 'en',
    ...over,
  }
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

/** Exactly what `<KybSubmitForm>` posts: every field it renders, a blank one as `''`. */
function submitTier(over: Record<string, string> = {}): FormData {
  const f = new FormData()
  const fields: Record<string, string> = {
    tier: 'T2',
    incorporationDate: '',
    bankAccountInOwnName: '',
    bankJurisdiction: '',
    idempotencyKey: 'kyb-submit-0001',
    locale: 'en',
    ...over,
  }
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

/** The keys a screen would travel under. Anything shaped like a result, a list, a score or a
 *  PEP flag (tests/perimeter/tenant-audit-no-screening.test.ts holds the same line). */
const SCREENING_KEY = /result|pep|screen|sanction|hit|match|near_?miss|flag|score|lists?$/i

const TENANT = session.organizationId

const CASES = [
  ['a clear owner', 'Imogen Hart', 'clear'],
  ['a near miss', 'SANCTION-NEAR Holdings Director', 'near_miss'],
  ['a sanctions hit', 'SANCTIONED Person', 'hit'],
] as const

beforeEach(() => {
  audited.length = 0
  statements.length = 0
  live.started.length = 0
  live.screened.length = 0
  live.opened.length = 0
  live.decided = false
})

describe('adding a beneficial owner tells the applicant nothing about the screen', () => {
  it('a hit, a near miss and a clear all answer ok("ubo_added")', async () => {
    for (const [what, name] of CASES) {
      const state = await addUboAction({ status: 'idle' }, addOwner(name))
      expect(state, what).toEqual({ status: 'ok', code: 'ubo_added', ref: undefined })
    }
  })

  it('the three answers are identical, field for field', async () => {
    const answers = []
    for (const [, name] of CASES) answers.push(JSON.stringify(await addUboAction({ status: 'idle' }, addOwner(name))))
    expect(new Set(answers).size).toBe(1)
    // And none of the retired codes is reachable any more.
    for (const a of answers) expect(a).not.toMatch(/ubo_clear|ubo_flagged|hit|near_miss|match/)
  })
})

describe('and the screen still runs and is still recorded', () => {
  for (const [what, name, result] of CASES) {
    it(`${what}: the sanctions_screen row carries "${result}", and the owner row points at it`, async () => {
      await addUboAction({ status: 'idle' }, addOwner(name))
      // The screen RAN — the adapter's, by name (never a substring check here) …
      expect(live.screened.map((x) => x.name)).toEqual([name])
      const screen = statements.find((s) => s.text.includes('insert into compliance.sanctions_screen'))
      expect(screen, 'the screen was written').toBeDefined()
      // … and its result is the row's (a clear is a literal in the statement, a hit or near miss a parameter).
      expect(`${screen?.text} ${JSON.stringify(screen?.values)}`).toContain(result)
      const owner = statements.find((s) => s.text.includes('insert into compliance.kyb_ubo'))
      expect(owner, 'the owner was written').toBeDefined()
      expect(owner?.values).toContain('66666666-6666-4666-8666-666666666666')
      // The name never lands in a column: only its hash (the action's own rule).
      for (const s of statements) expect(s.values).not.toContain(name)
    })

    it(`${what}: the result is kept for compliance in ONE staff-chain row that names the organisation`, async () => {
      await addUboAction({ status: 'idle' }, addOwner(name))
      const staff = audited.filter((a) => a.tenantId === null)
      expect(staff).toHaveLength(1)
      expect(staff[0]).toMatchObject({
        action: 'onboarding.kyb.ubo.add',
        resource: 'sanctions_screen:66666666-6666-4666-8666-666666666666',
        meta: { tenantId: TENANT, kybCheckId: KYB_CHECK, result, pep: false, country: 'GB' },
      })
    })
  }
})

describe("the applicant's own audit chain cannot tell a hit from a clear (verdict-0 #2)", () => {
  it('no row in the applicant chain carries a screening field', async () => {
    for (const [what, name] of CASES) {
      audited.length = 0
      await addUboAction({ status: 'idle' }, addOwner(name))
      const own = audited.filter((a) => a.tenantId === TENANT)
      expect(own.length, what).toBeGreaterThan(0)
      for (const row of own) {
        const keys = Object.keys(row.meta ?? {})
        expect(keys.filter((k) => SCREENING_KEY.test(k)), `${what}: ${row.action} ${JSON.stringify(row.meta)}`).toEqual([])
      }
    }
  })

  it('a hit, a near miss and a clear leave the SAME rows in the applicant chain, detail for detail', async () => {
    const chains: string[] = []
    for (const [, name] of CASES) {
      audited.length = 0
      await addUboAction({ status: 'idle' }, addOwner(name))
      chains.push(JSON.stringify(audited.filter((a) => a.tenantId !== null)))
    }
    // Same count (no extra row on a hit) and same detail (nothing the hash could commit to).
    expect(new Set(chains).size).toBe(1)
    expect(JSON.parse(chains[0])).toEqual([
      { tenantId: TENANT, action: 'onboarding.kyb.ubo.add', resource: `kyb_check:${KYB_CHECK}`, meta: { country: 'GB' } },
      { tenantId: TENANT, action: 'onboarding.kyb.ubo.add', meta: { outcome: 'ok' } },
    ])
  })
})

describe('an untouched form states nothing (verdict-1 #8)', () => {
  const insert = () => statements.find((s) => s.text.includes('insert into compliance.kyb_check'))
  /* The insert's parameters, in order: tenant, tier, bank-in-own-name, bank jurisdiction, incorporation date
     (lib/actions/onboarding/kyb.ts; the vendor's reference is stamped after the vendor opens the case). */
  const bankFacts = () => insert()?.values.slice(2, 5)

  it('the bank questions left blank are stored as NULL — not "yes", not the first country', async () => {
    const state = await submitKybTierAction({ status: 'idle' }, submitTier())
    expect(state).toEqual({ status: 'ok', code: 'kyb_submitted', ref: undefined })
    expect(bankFacts()).toEqual([null, null, null])
    const row = audited.find((a) => a.action === 'onboarding.kyb.submit' && a.meta && 'tier' in a.meta)
    expect(row?.meta).toEqual({ tier: 'T2', bankAccountInOwnName: null, bankJurisdiction: null, incorporationDate: null, vendorCase: 'opened' })
    // The vendor's case is opened for THIS check, after it is written (the intent row first).
    expect(live.opened).toEqual([KYB_CHECK])
  })

  it('an answered "yes" and "no" still reach the column as true and false', async () => {
    await submitKybTierAction({ status: 'idle' }, submitTier({ bankAccountInOwnName: 'yes', bankJurisdiction: 'gb', incorporationDate: '2019-03-01' }))
    expect(bankFacts()).toEqual([true, 'GB', '2019-03-01'])
    statements.length = 0
    await submitKybTierAction({ status: 'idle' }, submitTier({ bankAccountInOwnName: 'no' }))
    expect(bankFacts()).toEqual([false, null, null])
  })

  it('an answer that is neither blank, "yes" nor "no" is still refused', async () => {
    const state = await submitKybTierAction({ status: 'idle' }, submitTier({ bankAccountInOwnName: 'maybe' }))
    expect(state.status).toBe('invalid')
    expect(insert()).toBeUndefined()
  })

  it('an owner whose PEP question was left blank is not added, and not recorded as "not exposed"', async () => {
    const state = await addUboAction({ status: 'idle' }, addOwner('Imogen Hart', { pep: '' }))
    expect(state.status).toBe('invalid')
    expect(state.status === 'invalid' && Object.keys(state.fields)).toEqual(['pep'])
    expect(statements).toEqual([])
    // Nor when the field is missing altogether: there is no default answer any more.
    const f = addOwner('Imogen Hart')
    f.delete('pep')
    expect((await addUboAction({ status: 'idle' }, f)).status).toBe('invalid')
    expect(statements).toEqual([])
  })

  it('the four selects open on the blank answer, so the browser posts "" until someone chooses', () => {
    const src = readFileSync(join(process.cwd(), 'components/auth/onboarding-forms.tsx'), 'utf8')
    expect(src).toMatch(/const UNANSWERED: Option = \{ value: '', label: '—' \}/)
    for (const id of ['kyb-bank-own', 'kyb-bank-jur', 'ubo-country', 'ubo-pep']) {
      const at = src.indexOf(`id="${id}"`)
      expect(at, id).toBeGreaterThan(0)
      const options = src.slice(at).match(/options=\{\[([^\]]*)/)
      expect(options?.[1].trim().startsWith('UNANSWERED'), `${id}: ${options?.[1]}`).toBe(true)
    }
    // The PEP question has no safe default, so the browser will not submit it unanswered.
    expect(src.slice(src.indexOf('id="ubo-pep"'), src.indexOf('id="ubo-pep"') + 400)).toMatch(/\brequired\b/)
    // Nor has the owner's country: still required, and the action refuses the blank.
    expect(src.slice(src.indexOf('id="ubo-country"'), src.indexOf('id="ubo-country"') + 400)).toMatch(/\brequired\b/)
  })

  it("an owner whose country was left on the blank is not added, and no country is recorded for them", async () => {
    const state = await addUboAction({ status: 'idle' }, addOwner('Imogen Hart', { country: '' }))
    expect(state.status).toBe('invalid')
    expect(state.status === 'invalid' && Object.keys(state.fields)).toEqual(['country'])
    expect(statements).toEqual([])
    expect(audited).toEqual([])
  })

  it('an owner declared politically exposed is recorded as such', async () => {
    await addUboAction({ status: 'idle' }, addOwner('Imogen Hart', { pep: 'yes' }))
    const owner = statements.find((s) => s.text.includes('insert into compliance.kyb_ubo'))
    expect(owner?.values).toContain(true)
  })
})

describe("the check is this organisation's own, or nothing is written (verdict2-0 #5)", () => {
  const screenInsert = () => statements.find((s) => s.text.includes('insert into compliance.sanctions_screen'))
  const uboInsert = () => statements.find((s) => s.text.includes('insert into compliance.kyb_ubo'))

  it("adding an owner to this organisation's own check still works, and the owner insert is bound to the tenant", async () => {
    expect(await addUboAction({ status: 'idle' }, addOwner('Imogen Hart'))).toEqual({ status: 'ok', code: 'ubo_added', ref: undefined })
    const read = statements.find((s) => s.text.includes('from compliance.kyb_check where id'))
    expect(read?.text).toMatch(/where id = \?::uuid and tenant_id = \?::uuid/)
    expect(read?.values).toEqual([KYB_CHECK, TENANT])
    // The owner row takes its tenant and check FROM the check, selected under the same tenant.
    expect(uboInsert()?.text).toMatch(/select k\.tenant_id, k\.id,[\s\S]*from compliance\.kyb_check k[\s\S]*where k\.id = \?::uuid and k\.tenant_id = \?::uuid/)
    expect(uboInsert()?.values.slice(-2)).toEqual([KYB_CHECK, TENANT])
  })

  for (const [what, id] of [["another organisation's check", FOREIGN_CHECK], ['a check that does not exist', NO_CHECK]] as const) {
    it(`adding an owner to ${what} answers not_found, and screens, inserts and tells compliance nothing`, async () => {
      const state = await addUboAction({ status: 'idle' }, addOwner('SANCTIONED Person', { kybCheckId: id }))
      expect(state).toEqual({ status: 'error', code: 'not_found', ref: 'audit-1' })
      expect(screenInsert(), 'no screen row').toBeUndefined()
      expect(uboInsert(), 'no owner row').toBeUndefined()
      expect(audited.filter((a) => a.tenantId === null), 'no staff-chain row').toEqual([])
      // One row, in this organisation's chain, saying what happened — and naming no foreign id.
      expect(audited).toEqual([{ tenantId: TENANT, action: 'onboarding.kyb.ubo.add', resource: undefined, meta: { outcome: 'error', reason: 'not_found' } }])
    })

    it(`liveness on ${what} answers not_found, stamps nothing and starts nothing`, async () => {
      const state = await runLivenessAction({ status: 'idle' }, livenessForm(id))
      expect(state).toEqual({ status: 'error', code: 'not_found', ref: 'audit-1' })
      const stamp = statements.find((s) => s.text.includes('update compliance.kyb_check set liveness_consent_at'))
      expect(stamp?.text, 'the stamp is bound to the tenant and to an open check').toMatch(/where id = \?::uuid and tenant_id = \?::uuid and status = 'pending'/)
      expect(stamp?.values).toEqual([id, TENANT])
      expect(live.started, 'no video session').toEqual([])
      expect(audited).toEqual([{ tenantId: TENANT, action: 'onboarding.kyb.liveness', resource: undefined, meta: { outcome: 'error', reason: 'not_found' } }])
    })
  }

  it("somebody else's case and no case at all get the same answer, field for field", async () => {
    const a = JSON.stringify(await addUboAction({ status: 'idle' }, addOwner('Imogen Hart', { kybCheckId: FOREIGN_CHECK })))
    const b = JSON.stringify(await addUboAction({ status: 'idle' }, addOwner('Imogen Hart', { kybCheckId: NO_CHECK })))
    expect(a).toBe(b)
    const c = JSON.stringify(await runLivenessAction({ status: 'idle' }, livenessForm(FOREIGN_CHECK)))
    const d = JSON.stringify(await runLivenessAction({ status: 'idle' }, livenessForm(NO_CHECK)))
    expect(c).toBe(d)
  })

  it("the consent on this organisation's own check is recorded, and the answer is the same whatever the name", async () => {
    expect(await runLivenessAction({ status: 'idle' }, livenessForm(KYB_CHECK))).toEqual({ status: 'ok', code: 'liveness_consented', ref: undefined })
    expect(audited.find((a) => a.resource === `kyb_check:${KYB_CHECK}`)?.meta).toMatchObject({ outcome: 'consented' })
    const name = session.name
    session.name = 'FAIL-LIVENESS Officer'
    try {
      expect(await runLivenessAction({ status: 'idle' }, livenessForm(KYB_CHECK, 'liveness-key-0003'))).toEqual({ status: 'ok', code: 'liveness_consented', ref: undefined })
    } finally {
      session.name = name
    }
    expect(live.started).toEqual([])
  })
})

/** Exactly what the video check posts (components/auth/video-check-form.tsx): the consent tick
 *  is `livenessConsent=on` (J32, W2-L7). */
function livenessForm(kybCheckId: string, idempotencyKey = 'liveness-key-0001', consent = true): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries({ kybCheckId, idempotencyKey, locale: 'en', ...(consent ? { livenessConsent: 'on' } : {}) })) f.append(k, v)
  return f
}

describe('a video check starts only after the explicit consent tick (J32, W2-L7)', () => {
  it('without the tick: refused liveness_consent_missing, nothing stamped', async () => {
    statements.length = 0
    audited.length = 0
    const state = await runLivenessAction({ status: 'idle' }, livenessForm(KYB_CHECK, 'liveness-key-0404', false))
    expect(state).toMatchObject({ status: 'refused', code: 'liveness_consent_missing' })
    expect(statements.some((s) => s.text.includes('update compliance.kyb_check')), 'nothing stamped').toBe(false)
  })

  it('with the tick: the consent and `consented` are stamped in one statement, and nothing is started', async () => {
    statements.length = 0
    expect(await runLivenessAction({ status: 'idle' }, livenessForm(KYB_CHECK, 'liveness-key-0405'))).toMatchObject({ status: 'ok', code: 'liveness_consented' })
    const stamp = statements.find((s) => s.text.includes('update compliance.kyb_check set liveness_consent_at'))
    expect(stamp?.text).toContain('liveness_consent_at = ops.now()')
    expect(stamp?.text).toContain("then 'consented'")
    expect(statements.some((s) => s.text.includes('video_liveness_at'))).toBe(false)
    expect(live.started).toEqual([])
  })
})

/* SECURITY-R1 SEC-029 (24 Sep 2026). The owner's name is kept only as a KEYED hash of its
   canonical form, so the same-group check at match sees one person typed three ways as one
   person. It was `sha256(name.trim().toLowerCase())`: unkeyed, and three values for
   "İsmail Yılmaz", "ISMAIL YILMAZ" and "Ismail  Yilmaz". */
describe('the owner is kept as one keyed hash, however the name was typed (SEC-029)', () => {
  const uboHash = () => statements.find((s) => s.text.includes('insert into compliance.kyb_ubo'))?.values[0] as string

  it('the screen row and the owner row carry HMAC(UBO_NAME_KEY, canonical name)', async () => {
    const { uboNameHash } = await import('@/domain/identity/ubo-name')
    const { requireSecret } = await import('@/lib/env/secret')
    statements.length = 0
    await addUboAction({ status: 'idle' }, addOwner('İsmail Yılmaz'))
    const expected = uboNameHash('ismail yilmaz', requireSecret('UBO_NAME_KEY'))
    expect(uboHash()).toBe(expected)
    const screen = statements.find((s) => s.text.includes('insert into compliance.sanctions_screen'))
    expect(screen?.values).toContain(expected)
  })

  it('three spellings of one person are one value', async () => {
    const seen = new Set<string>()
    for (const [i, name] of ['İsmail Yılmaz', 'ISMAIL YILMAZ', 'Ismail  Yilmaz'].entries()) {
      statements.length = 0
      await addUboAction({ status: 'idle' }, addOwner(name, { idempotencyKey: `ubo-spelling-${i}` }))
      seen.add(uboHash())
    }
    expect(seen.size).toBe(1)
  })

  it('a name with a line break is refused as invalid (SEC-039)', async () => {
    expect((await addUboAction({ status: 'idle' }, addOwner('Imogen\nHart'))).status).toBe('invalid')
  })
})

describe('SEC2-033 and Part 3: the consent is for an open check of ours, and the door starts the video', () => {
  it('a decided check of our own: not_found, nothing stamped, nothing started', async () => {
    live.decided = true
    expect(await runLivenessAction({ status: 'idle' }, livenessForm(KYB_CHECK, 'liveness-key-0503'))).toEqual({ status: 'error', code: 'not_found', ref: 'audit-1' })
    expect(live.started).toEqual([])
  })

  it('the action calls no vendor at all: the session is the door\'s (lib/identity/doors.ts)', () => {
    const src = readFileSync(join(process.cwd(), 'lib/actions/onboarding/kyb.ts'), 'utf8')
    const body = src.slice(src.indexOf('export async function runLivenessAction'), src.indexOf('const OwnAccountInput'))
    expect(body).not.toMatch(/adapters\(\)|liveness\.start|liveness\.result/)
  })
})

describe('Part 3 (L4): the screen is the adapter\'s, and a screen the vendor has not answered waits', () => {
  it('no substring check on a name is left in the action', () => {
    const src = readFileSync(join(process.cwd(), 'lib/actions/onboarding/kyb.ts'), 'utf8')
    expect(src).not.toMatch(/function screenOf|includes\('SANCTIONED'\)|NEARMISS/)
  })

  it('a pending screen: the same answer, no screen row, a request naming the owner row, "pending" on the staff chain only', async () => {
    const state = await addUboAction({ status: 'idle' }, addOwner('Ada SCREEN-PENDING Lovelace'))
    expect(state).toEqual({ status: 'ok', code: 'ubo_added', ref: undefined })
    expect(statements.some((s) => s.text.includes('insert into compliance.sanctions_screen'))).toBe(false)
    const request = statements.find((s) => s.text.includes('insert into compliance.screen_request'))
    expect(request?.values).toEqual(expect.arrayContaining([TENANT, 'ubo', KYB_CHECK, 'ubo-1', 'scr_1', 'onboarding']))
    expect(audited.find((a) => a.tenantId === null)?.meta).toMatchObject({ result: 'pending' })
    const own = audited.filter((a) => a.tenantId === TENANT)
    for (const row of own) expect(Object.keys(row.meta ?? {}).filter((k) => SCREENING_KEY.test(k))).toEqual([])
  })
})
