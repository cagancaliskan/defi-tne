/* Staff step-up — "Confirm it's you first →", back to the SHEET (Wave 5, W5-L1, 26 Sep 2026;
   BUILD-SPEC-W3-7 V17, §4.5; SECURITY-R2 TCD-8; components/staff/step-up.ts).

   A second-person act refused with `step_up_required` offers one way on: /account/confirm, with
   `next` the sheet the person was in — its query included, because a staff sheet IS its query
   (`/desk?sheet=transfer&id=…&step=match`). This holds:

     1. every staff sheet builder's URL survives the round trip: `next` is exactly the
        locale-prefixed sheet URL and `safeNextPath` (lib/auth/step-up.ts) accepts it unchanged
        — the desk transfer sheet (at its match step), the provider request sheet, the compliance
        four-eyes sheets and the halt sheets;
     2. the remedy is worded `common.staff.fourEyes.stepUpFirst` in both locales and is rendered
        by the shared <Refusal> as its one link, where every area form draws it;
     3. `withStaffStepUp` puts it in an area's `remedies` map and keeps the others;
     4. the client hook reads the path AND the query (the forms that built `next` from the
        pathname alone dropped the sheet).
   The four-eyes review's own step-up line is held in four-eyes-review.test.ts. Rendered with
   `createElement` — vitest.config.ts collects `*.test.ts` only. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth/session', () => ({ NotPermitted: class NotPermitted extends Error {} }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))

const { sheetHere, staffStepUp, staffStepUpHref, withStaffStepUp, STAFF_STEP_UP_KEY, STEP_UP_REQUIRED } = await import('@/components/staff/step-up')
const { safeNextPath, STEP_UP_REQUIRED: SERVER_CODE } = await import('@/lib/auth/step-up')
const { Refusal } = await import('@/components/app/refusal')
const { pathOf, routes } = await import('@/lib/routes')

const ROOT = join(__dirname, '..', '..', '..', '..')
const ID = '0b6f6a2c-5d1e-4f4a-9a7e-3c2d1b0a9f8e'
const common = (locale: 'en' | 'tr') => JSON.parse(readFileSync(join(ROOT, 'messages', locale, 'common.json'), 'utf8')) as { staff: { fourEyes: { stepUpFirst: string } } }

/** The `next` a step-up href carries, decoded the way /account/confirm reads it. */
const nextOf = (href: string): string | null => new URLSearchParams(href.slice(href.indexOf('?') + 1)).get('next')

const SHEETS: readonly [string, string][] = [
  ['the desk transfer sheet at its match step', `${routes.desk.sheet('transfer', ID)}&step=match`],
  ['the provider request sheet', routes.provider.sheet('request', ID)],
  ['a compliance four-eyes sheet', routes.compliance.sheet('payouts', ID)],
  ['the index pack sheet', routes.index.sheet('pack', ID)],
  ['the Halt… sheet', routes.compliance.haltNew()],
  ['a halt record', routes.compliance.haltSheet(ID)],
]

describe('staff step-up: back to the sheet, not the page (V17)', () => {
  it('the code is the server’s own', () => {
    expect(STEP_UP_REQUIRED).toBe(SERVER_CODE)
  })

  it.each(SHEETS)('%s: next is the locale-prefixed sheet URL, and safeNextPath keeps it whole', (_name, sheet) => {
    for (const locale of ['en', 'tr'] as const) {
      const href = staffStepUpHref(locale, sheet)
      expect(pathOf(href)).toBe(routes.account.confirm)
      const next = nextOf(href)
      expect(next).toBe(`/${locale}${sheet}`)
      expect(safeNextPath(next), `${next} must pass safeNextPath unchanged`).toBe(next)
      expect(next).toContain('sheet=')
    }
  })

  it('a path that already carries the locale is not prefixed twice; a fragment is dropped; the root is the locale', () => {
    expect(sheetHere('en', '/en/desk?sheet=transfer&id=x')).toBe('/en/desk?sheet=transfer&id=x')
    expect(sheetHere('tr', '/desk?sheet=transfer&id=x#match')).toBe('/tr/desk?sheet=transfer&id=x')
    expect(sheetHere('en', '/')).toBe('/en')
    expect(sheetHere('en', 'compliance')).toBe('/en/compliance')
    expect(sheetHere('en', '/entity')).toBe('/en/entity')
  })

  it('the words are common.staff.fourEyes.stepUpFirst, in both locales', () => {
    expect(STAFF_STEP_UP_KEY).toBe('common.staff.fourEyes.stepUpFirst')
    expect(common('en').staff.fourEyes.stepUpFirst).toBe("Confirm it's you first")
    expect(common('tr').staff.fourEyes.stepUpFirst.length).toBeGreaterThan(0)
  })

  it('the shared <Refusal> draws it as its one link, and the code stays in the fold', () => {
    const sheet = routes.provider.sheet('request', ID)
    const remedy = staffStepUp("Confirm it's you first", 'en', sheet)
    const html = renderToStaticMarkup(
      h(Refusal, { code: STEP_UP_REQUIRED, rule: null, message: 'Confirm it is you to continue.', action: remedy, labels: { label: 'Details', rule: 'Rule', audited: 'Recorded.' } }),
    )
    const link = /<a href="([^"]+)"[^>]*>([^<]+)<\/a>/.exec(html)
    expect(link?.[2]).toBe('Confirm it&#x27;s you first')
    expect(nextOf(link?.[1]?.replace(/&amp;/g, '&') ?? '')).toBe(`/en${sheet}`)
    expect(html).toContain(`<code>${STEP_UP_REQUIRED}</code>`)
  })

  it('withStaffStepUp puts the staff remedy in an area’s remedies map and keeps every other', () => {
    const other = { label: 'Open Account › Security', href: routes.account.security }
    const labels = { fallback: 'x', remedies: { step_up_required: { label: "Confirm it's you", href: '/account/confirm?next=%2Fen%2Fcompliance' }, mfa_required: other } }
    const remedy = staffStepUp("Confirm it's you first", 'en', routes.compliance.sheet('payouts', ID))
    const out = withStaffStepUp(labels, remedy)
    expect(out.remedies.step_up_required).toEqual(remedy)
    expect(out.remedies.mfa_required).toEqual(other)
    expect(out.fallback).toBe('x')
    expect(labels.remedies.step_up_required.label, 'the input is not changed').toBe("Confirm it's you")
    expect(withStaffStepUp({}, remedy).remedies).toEqual({ step_up_required: remedy })
  })

  it('the client hook builds next from the path AND the query, through the one builder', () => {
    const src = readFileSync(join(ROOT, 'components', 'staff', 'use-staff-step-up.ts'), 'utf8')
    expect(src).toMatch(/^'use client'/)
    expect(src).toContain('useSearchParams()')
    expect(src).toContain("from '@/i18n/navigation'")
    expect(src).toMatch(/staffStepUpHref\(locale, query \? `\$\{pathname\}\?\$\{query\}` : pathname\)/)
  })
})
