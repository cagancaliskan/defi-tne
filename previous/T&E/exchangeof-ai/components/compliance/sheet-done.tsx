'use client'
/* useSheetDone() — a compliance decision taken in a SHEET says so in the sheet's own URL (Wave 5,
   W5-L3, 26 Sep 2026; w5-staff-lists.md §3.3).

     const done = useSheetDone(doneHref)       // doneHref: the sheet's own address
     onDone={() => { if (!done('released')) setDone('release') }}

   On `ok` the form replaces the address with `…&done=<outcome>`: the page is read again (the list
   under the sheet loses the row it just decided), and the sheet — which reads `done` before it
   reads the record — draws the one status line and "Next: …" to the next row, or "That was the
   last one." (<Decided>). It never moves on by itself. The outcome is a word from a closed list
   (`DONE_NOTICE`, app/[locale]/(staff)/compliance/_sheets/done.ts); an unknown one is ignored.

   Without a `doneHref` (a form still mounted on a page, not in a sheet) nothing navigates and the
   form keeps its own in-place notice, as before. */
import { useCallback, useEffect } from 'react'

import { useRouter } from '@/i18n/navigation'

/** The `done` address for an outcome, or null without a sheet. */
export function doneUrl(doneHref: string | undefined, outcome: string): string | null {
  if (!doneHref) return null
  return `${doneHref}${doneHref.includes('?') ? '&' : '?'}done=${encodeURIComponent(outcome)}`
}

/** For a form wrapper that RENDERS its `onDone` (components/auth/auth-form.tsx): the navigation
 *  happens after commit, never during render, and nothing is drawn meanwhile. */
export function SheetDoneNav({ href }: { href: string }) {
  const router = useRouter()
  useEffect(() => {
    router.replace(href, { scroll: false })
  }, [router, href])
  return null
}

/** Returns `done(outcome)`: true when it navigated, false when the caller should say it in place. */
export function useSheetDone(doneHref: string | undefined): (outcome: string) => boolean {
  const router = useRouter()
  return useCallback(
    (outcome: string): boolean => {
      const href = doneUrl(doneHref, outcome)
      if (href === null) return false
      router.replace(href, { scroll: false })
      return true
    },
    [router, doneHref],
  )
}
