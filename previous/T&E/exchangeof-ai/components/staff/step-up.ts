/* STAFF STEP-UP — "Confirm it's you first →", back to the SHEET (Wave 5, W5-L1, 26 Sep 2026;
   BUILD-SPEC-W3-7 V17, SECURITY-R2 TCD-8, w5-staff-lists.md §3.4).

   A second-person act asks for the password again (lib/auth/step-up.ts, ten minutes), and the
   refusal's one way on is /account/confirm with `?next=` the place to come back to. Every area
   form already offers it, but each built `next` from the page's PATH — `herePath(locale,
   pathname)` in components/desk/desk-form.tsx and components/index/action-form.tsx, the page's
   route in components/compliance/refusal-labels.ts — and a staff decision is taken in a SHEET,
   whose address is the query: `/desk?sheet=transfer&id=…&step=match`. Coming back to `/desk`
   lands the person on the list with the sheet closed, and the act they were half-way through is
   gone. So every staff sheet form words the refusal "Confirm it's you first" and sends `next` to
   the sheet URL itself — the desk transfer sheet, the provider request sheet, the four-eyes
   sheets, the deal recovery and invoice, the authority confirm and the terms confirm (V17).

   `safeNextPath` accepts exactly this shape: a locale-prefixed path and a query of
   `[A-Za-z0-9-._~%&=+]` (lib/auth/step-up.ts NEXT_PATH) — which is what `withQuery` writes —
   with no fragment. tests/unit/components/staff/step-up.test.ts holds every builder's output to it.

   Pure: no React, no next-intl, no server module — a server page builds the remedy with
   `staffStepUp`, a client form with `useStaffStepUpHref` (./use-staff-step-up.ts). */
import { routes, withQuery } from '@/lib/routes'

/** The refusal code (lib/auth/step-up.ts `STEP_UP_REQUIRED`, spelled here because that module
 *  imports the session). Identical in both locales and in the audit row (rule 10). */
export const STEP_UP_REQUIRED = 'step_up_required' as const

/** The remedy's words, "Confirm it's you first" (both locales, W5-C). */
export const STAFF_STEP_UP_KEY = 'common.staff.fourEyes.stepUpFirst' as const

/** A refusal's one next step: its words and a locale-less href for `@/i18n/navigation`. */
export type StaffRemedy = { label: string; href: string }

/** The sheet the person is in, as `safeNextPath` accepts it: `/en/desk?sheet=transfer&id=…`.
 *  `sheetUrl` is a locale-less internal href — a lib/routes.ts builder's output, or the
 *  browser's own path and query — and a fragment is dropped (NEXT_PATH has none). */
export function sheetHere(locale: string, sheetUrl: string): string {
  const hashAt = sheetUrl.indexOf('#')
  const href = hashAt === -1 ? sheetUrl : sheetUrl.slice(0, hashAt)
  const queryAt = href.indexOf('?')
  const rawPath = queryAt === -1 ? href : href.slice(0, queryAt)
  const query = queryAt === -1 ? '' : href.slice(queryAt + 1)
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`
  // A path already carrying this locale (the browser's own pathname) is not prefixed twice.
  const prefixed = path === `/${locale}` || path.startsWith(`/${locale}/`) ? path : path === '/' ? `/${locale}` : `/${locale}${path}`
  return query ? `${prefixed}?${query}` : prefixed
}

/** /account/confirm, and back to this sheet afterwards. */
export function staffStepUpHref(locale: string, sheetUrl: string): string {
  return withQuery(routes.account.confirm, { next: sheetHere(locale, sheetUrl) })
}

/** The remedy a staff sheet hands its form for `step_up_required`: `label` is the translated
 *  `STAFF_STEP_UP_KEY`. */
export function staffStepUp(label: string, locale: string, sheetUrl: string): StaffRemedy {
  return { label, href: staffStepUpHref(locale, sheetUrl) }
}

/** An area's form labels with the staff step-up in its `remedies` map — for the wrappers that
 *  take one (`ComplianceForm`, `AdminForm`): `withStaffStepUp(await complianceRefusalLabels(…),
 *  staffStepUp(…))`. Every other remedy is kept. */
export function withStaffStepUp<L extends { remedies?: Readonly<Record<string, StaffRemedy>> }>(
  labels: L,
  remedy: StaffRemedy,
): L & { remedies: Readonly<Record<string, StaffRemedy>> } {
  return { ...labels, remedies: { ...labels.remedies, [STEP_UP_REQUIRED]: remedy } }
}
