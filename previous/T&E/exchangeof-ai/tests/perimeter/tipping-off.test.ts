/* Tipping off — an applicant never learns a sanctions-screen result from us (G3, Wave 0,
   24 Sep 2026; plan §1 "Three control gaps").

   THE DEFECT. Three customer surfaces showed the screen's result to the entity being
   screened:
     · /waitlist — a tile saying "A possible match is with compliance. The application stops
       here until it is resolved.", the instant it ran, and the codes of every list screened
       (OFAC, EU, UK, …), read by `entityScreenFor()`;
     · /onboarding/kyb — a "Screen hits" count of beneficial owners, and every UBO add
       answering "No match" or "Possible match";
     · /settings/org — "Beneficial owners flagged" as a KPI.
   All three came from `kybChecksOf().uboFlagged` (since LP-6 compliance's `kybChecksFor`) or
   `entityScreenFor`.

   THE RULE. The screen still runs and is still recorded, and compliance still reads it. What
   leaves the customer surfaces is the RESULT, at every layer it could leak from:

     · SOURCE  no file an applicant's page is built from — app/[locale]/(auth),
               app/[locale]/onboarding, app/[locale]/(customer), components/auth — names the
               screening table, the staff read, the flagged count or the list codes;
     · QUERY   the applicant's read (`kybChecksForApplicant`) neither fetches nor types a
               screening field, and `onboardingState` uses it; the staff read keeps the count
               and is compliance's own (`kybChecksFor`, lib/queries/compliance/kyb.ts, LP-6:
               only app_compliance reads a screen's result), still what /compliance/kyb reads;
     · ACTION  adding an owner answers one code whatever the screen said
               (the behaviour is pinned in tests/actions/onboarding/kyb.test.ts);
     · COPY    the customer namespaces carry no key and no sentence for a screen result;
     · DATA    against the walkthrough database, the applicant read returns the same checks as
               the staff read, minus the one field. */
import { afterAll, describe, expect, it } from 'vitest'

import { HAS_DB, ROOT, catalog, closePerimeterDb, code, describeDb, read, repoFiles } from '../helpers/perimeter'
import { relative } from 'node:path'

const TITLE = 'Tipping off · no applicant-facing surface reads, fetches, returns or words a sanctions-screen result'

// B1-R (W4): app/[locale]/onboarding is gone — its steps are Settings sheets, inside (customer).
const CUSTOMER_SURFACES = ['app/[locale]/(auth)', 'app/[locale]/(customer)', 'components/auth', 'components/settings']

/** What a customer surface may never name. Comments are stripped first (`code()`): a comment
 *  explaining why the tile is gone is not a leak. */
const FORBIDDEN: [RegExp, string][] = [
  [/sanctions_screen/, 'the screening table'],
  [/\buboFlagged\b|\bubo_flagged\b/, 'the flagged-owner count'],
  [/\bentityScreenFor\b/, 'the entity-screen read'],
  [/\bscreen\.lists\b/, 'the list codes'],
  [/\bkybChecksOf\b|\bkybChecksFor\b/, 'the staff KYB read (use kybChecksForApplicant)'],
  [/\bubo_clear\b|\bubo_flagged\b|\buboScreen(Hit|Clear)\b/, 'a screen-dependent UBO answer'],
  [/\bsanctions(Hit|Clear|Pending|Heading)\b|\blistsLabel\b|\bkpiUboFlagged\b|\bkpiUbo\b/, 'a retired screening message key'],
]

function rel(file: string): string {
  return relative(ROOT, file)
}

afterAll(async () => {
  await closePerimeterDb()
  if (HAS_DB) {
    const { closeDb } = await import('@/lib/db/client')
    await closeDb()
  }
})

describe(TITLE, () => {
  it('SOURCE: no customer-facing file names the screening table, the staff read, the flagged count or the list codes', () => {
    const files = repoFiles(CUSTOMER_SURFACES)
    expect(files.length, 'the scan found the customer surfaces').toBeGreaterThan(20)
    const hits: string[] = []
    for (const file of files) {
      const src = code(rel(file))
      for (const [re, what] of FORBIDDEN) if (re.test(src)) hits.push(`${rel(file)}: ${what} (${re})`)
    }
    expect(hits).toEqual([])
  })

  it('SOURCE: the three pages that leaked read the applicant query, and the waitlist reads no screen at all', () => {
    // W4 (B1-R): /onboarding/kyb and /settings/org are Settings › Company and its verify sheet.
    for (const page of ['app/[locale]/(customer)/settings/_sheets/verify.tsx', 'app/[locale]/(customer)/settings/_sections/company.tsx']) {
      expect(code(page), page).toMatch(/\bkybChecksForApplicant\(|\bonboardingState\(/)
    }
    const waitlist = code('app/[locale]/(auth)/waitlist/page.tsx')
    expect(waitlist).not.toMatch(/screen/i)
    expect(waitlist).toMatch(/waitlist\.pendingBody/)
  })

  it('QUERY: `entityScreenFor` is gone from lib/, not just unrendered', () => {
    const exported = repoFiles(['lib']).filter((f) => /\bentityScreenFor\b/.test(code(rel(f))))
    expect(exported.map(rel)).toEqual([])
  })

  it('QUERY: the applicant read neither fetches nor types a screening field; the staff read keeps it', () => {
    const src = code('lib/queries/auth/onboarding.ts')
    const between = (from: RegExp, to: RegExp): string => {
      const start = src.search(from)
      expect(start, String(from)).toBeGreaterThanOrEqual(0)
      const rest = src.slice(start)
      const end = rest.slice(1).search(to)
      return end < 0 ? rest : rest.slice(0, end + 1)
    }
    const applicantType = between(/export type ApplicantKybCheckRow\b/, /\n}/)
    const columns = between(/const APPLICANT_KYB_COLUMNS\b/, /`/)
    const applicantRead = between(/export async function kybChecksForApplicant\b/, /\nexport /)
    for (const [part, text] of [['type', applicantType], ['columns', columns], ['read', applicantRead]] as const) {
      expect(text, `ApplicantKyb ${part}`).not.toMatch(/sanctions_screen|screen_result|ubo_flagged|uboFlagged/)
    }
    // onboardingState — the stepper and /settings/org — derives from the applicant read.
    const state = between(/export async function onboardingState\b/, /\n}/)
    expect(state).toMatch(/\bkybChecksForApplicant\(/)
    expect(state).not.toMatch(/\bkybChecksOf\(|\bkybChecksFor\(/)
    // The count is still measured, for staff: hiding it from the applicant is not deleting it.
    // Since LP-6 the staff read is compliance's (0907: only app_compliance reads the result).
    expect(src).not.toMatch(/\bkybChecksOf\b/)
    const staff = code('lib/queries/compliance/kyb.ts')
    const staffRead = staff.slice(staff.search(/export async function kybChecksFor\b/))
    expect(staffRead.slice(0, staffRead.search(/\n}/))).toMatch(/readAsCompliance\([\s\S]*compliance\.sanctions_screen/)
    expect(staff).toMatch(/\bkybChecksFor\(session, tenantId\)/)
  })

  it('ACTION: adding an owner returns one code, never one chosen by the screen result', () => {
    const src = code('lib/actions/onboarding/kyb.ts')
    const add = src.slice(src.search(/export async function addUboAction\b/))
    const body = add.slice(0, add.slice(1).search(/\nexport /) + 1)
    const returns = [...body.matchAll(/return ok\(([^)]*)\)/g)].map((m) => m[1].trim())
    expect(returns).toEqual(["'ubo_added'"])
    // And the screen is still written — the check runs, only its answer stays with compliance. Since Round 4 · Part 3
    // (lane L4) the write is the one screen writer's (lib/identity/screen.ts), reached through `recordOwner`.
    expect(body).toMatch(/recordOwner\(/)
    expect(code('lib/actions/onboarding/kyb.ts')).toMatch(/insertScreenRows\(/)
    expect(code('lib/identity/screen.ts')).toMatch(/insert into compliance\.sanctions_screen/)
  })

  it('COPY: the customer namespaces carry no key and no sentence for a screen result, in either locale', () => {
    const leaves = (node: unknown, prefix = ''): [string, string][] =>
      node && typeof node === 'object'
        ? Object.entries(node as Record<string, unknown>).flatMap(([k, v]) =>
            typeof v === 'string' ? [[prefix + k, v] as [string, string]] : leaves(v, `${prefix}${k}.`),
          )
        : []
    const RESULT_KEY = /sanctions(Hit|Clear|Pending|Heading)|listsLabel|uboScreen|uboFlagged|kpiUbo(Flagged)?$|kpiUboNote/
    const RESULT_WORDS: Record<'en' | 'tr', RegExp> = {
      en: /possible match|no match\b|screen hits?\b|flagged/i,
      tr: /olası (bir )?eşleşme|eşleşme yok|tarama eşleşmesi|şaretlenen/i,
    }
    const bad: string[] = []
    for (const locale of ['en', 'tr'] as const) {
      for (const ns of ['auth', 'onboarding', 'settings']) {
        const file = `messages/${locale}/${ns}.json`
        for (const [key, value] of leaves(JSON.parse(read(file)))) {
          if (RESULT_KEY.test(key)) bad.push(`${file}: key ${key}`)
          if (RESULT_WORDS[locale].test(value)) bad.push(`${file}: ${key} = ${value}`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  /* W2 F2: Home's setup rows say a pending verification "waits for review by our compliance
     team" — never why, never a screen. The composer and the renderer are held to the same list,
     and the row words (`common.work.*`, the terms check included) to the same sentences. */
  it('HOME: the work composer and renderer name no screen, and `common.work.*` words no result', () => {
    const hits: string[] = []
    for (const file of ['lib/queries/work.ts', 'components/app/work-rows.tsx', 'components/app/work-list.tsx', 'components/app/work-item.tsx']) {
      const src = code(file)
      for (const [re, what] of FORBIDDEN) if (re.test(src)) hits.push(`${file}: ${what} (${re})`)
      if (/screen(ing)?|sanction|hit/i.test(src)) hits.push(`${file}: a screening word`)
    }
    const RESULT_WORDS: Record<'en' | 'tr', RegExp> = {
      en: /possible match|no match\b|screen|sanction|flagged/i,
      tr: /olası (bir )?eşleşme|eşleşme yok|tarama|yaptırım|şaretlenen/i,
    }
    const leaves = (node: unknown, prefix = ''): [string, string][] =>
      node && typeof node === 'object'
        ? Object.entries(node as Record<string, unknown>).flatMap(([k, v]) =>
            typeof v === 'string' ? [[prefix + k, v] as [string, string]] : leaves(v, `${prefix}${k}.`),
          )
        : []
    for (const locale of ['en', 'tr'] as const) {
      const work = (JSON.parse(read(`messages/${locale}/common.json`)) as { work: unknown }).work
      for (const [key, value] of leaves(work, 'common.work.')) if (RESULT_WORDS[locale].test(value)) hits.push(`${locale}: ${key} = ${value}`)
    }
    expect(hits).toEqual([])
  })
})

describeDb(`${TITLE} — against the walkthrough database`, () => {
  it('DATA: the applicant read returns the same checks as the staff read, minus the flagged count', async () => {
    // The tenant with the most recorded owners, so the comparison has something in it.
    const [tenant] = await catalog((sql) => sql<{ id: string }[]>`
      SELECT k.tenant_id::text AS id
        FROM compliance.kyb_check k LEFT JOIN compliance.kyb_ubo u ON u.kyb_check_id = k.id
       GROUP BY k.tenant_id ORDER BY count(u.id) DESC, k.tenant_id LIMIT 1`)
    expect(tenant, 'the walkthrough seed has a KYB check').toBeDefined()

    const { kybChecksForApplicant } = await import('@/lib/queries/auth/onboarding')
    const { kybChecksFor } = await import('@/lib/queries/compliance/kyb')
    const complianceSeat = {
      sessionId: 's', userId: '00000000-0000-4000-8000-000000000000', name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
      organizationId: null, organizationName: null, role: 'compliance', orgType: 'te_staff', kybTier: 'T0', memberships: [], impersonatedBy: null, ip: null,
    } as never
    const [applicant, staff] = await Promise.all([kybChecksForApplicant(tenant.id), kybChecksFor(complianceSeat, tenant.id)])

    expect(applicant.length).toBeGreaterThan(0)
    expect(applicant.map((r) => r.id)).toEqual(staff.map((r) => r.id))
    for (const row of applicant) expect(Object.keys(row).some((k) => /flag|screen|sanction/i.test(k)), JSON.stringify(row)).toBe(false)
    expect(applicant).toEqual(staff.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'uboFlagged'))))
    expect(staff.every((r) => Number.isInteger(r.uboFlagged))).toBe(true)
  })
})
