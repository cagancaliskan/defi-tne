'use client'
/* useStaffStepUpHref() — the step-up remedy's href for a CLIENT form inside a staff sheet (Wave 5,
   W5-L1, 26 Sep 2026; BUILD-SPEC-W3-7 V17; ./step-up.ts says why).

     const href = useStaffStepUpHref()      // /account/confirm?next=/en/desk%3Fsheet%3Dtransfer…

   The form wrappers that word the refusal in the browser (components/desk/desk-form.tsx,
   components/index/action-form.tsx) built `next` from the pathname alone, which drops the sheet.
   This reads the path AND the query at render — the URL owns a staff sheet, so the query is the
   sheet — and hands both to the one builder the server side uses. `useSearchParams` is
   next/navigation's (only its redirect and router are banned, rule 11); the pathname is
   `@/i18n/navigation`'s, locale-less. */
import { useLocale } from 'next-intl'
import { useSearchParams } from 'next/navigation'

import { usePathname } from '@/i18n/navigation'
import { staffStepUpHref } from './step-up'

export function useStaffStepUpHref(): string {
  const locale = useLocale()
  const pathname = usePathname()
  const query = useSearchParams().toString()
  return staffStepUpHref(locale, query ? `${pathname}?${query}` : pathname)
}
