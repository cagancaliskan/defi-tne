'use client'
/* <SheetStepper> — Previous and Next through the list a staff sheet was opened from (Wave 5,
   W5-L1, 26 Sep 2026; w5-staff-lists.md §3.3, W5-2; BUILD-SPEC-W3-7 V10).

     <RouteSheet … stepper={<SheetStepper prevHref={…} nextHref={…} labels={…} />}>

   Two stock `Button asChild variant="ghost" size="sm"` LINKS with their words — never ‹ ›, which
   DESIGN-DIRECTION §2.8 does not allow as icon-only controls — in the sheet's title row before ×.
   The hrefs come from `stepOf(rows, key)` (lib/queries/staff/work-queue.ts) over the list's own
   order, so the sheet steps exactly as the list reads. At an end the missing link is NOT DRAWN
   (never a disabled button); with neither, nothing is drawn. The words stay at every width — the
   pattern (21st #25103, Numberless Pagination) hides them below `sm`, and we do not (A5 §12).

   J = next, K = previous. The keys answer only while the reader is not typing (the shortcut
   listener's own `isTyping`), only with the single-character switch on (`useSingleKey`, the one
   the shortcuts sheet shows — WCAG 2.2 SC 2.1.4), and only while this sheet is the top layer: a
   confirm, a menu or a listbox opened over it owns the keyboard. It NEVER MOVES ON BY ITSELF —
   no timer, no navigation but the reader's own key or click. Stepping replaces nothing: it is a
   navigation like the link, with `scroll: false` so the page under the sheet does not jump. */
import { useEffect } from 'react'

import { isTyping, useSingleKey } from '@/components/app/shortcuts'
import { Button } from '@/components/ui/button'
import { Link, useRouter } from '@/i18n/navigation'

export type SheetStepperLabels = {
  /** The group's name for assistive tech: "Move through the list" (`common.staff.stepper.label`). */
  group: string
  previous: string
  next: string
}

/** A layer over the sheet owns the keys: a second dialog (a confirm), an alert dialog, a menu or
 *  an open listbox. The sheet itself is the one dialog the stepper lives in. */
function layerOverSheet(): boolean {
  if (document.querySelectorAll('[role="dialog"]').length > 1) return true
  return !!document.querySelector('[role="alertdialog"], [role="menu"], [role="listbox"]')
}

export function SheetStepper({ prevHref, nextHref, labels }: { prevHref: string | null; nextHref: string | null; labels: SheetStepperLabels }) {
  const router = useRouter()
  const singleKey = useSingleKey()

  useEffect(() => {
    if (!singleKey || (prevHref === null && nextHref === null)) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
      if (isTyping(e.target) || layerOverSheet()) return
      const key = e.key.toLowerCase()
      const href = key === 'j' ? nextHref : key === 'k' ? prevHref : null
      if (href === null) return
      e.preventDefault()
      router.push(href, { scroll: false })
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [singleKey, prevHref, nextHref, router])

  if (prevHref === null && nextHref === null) return null

  return (
    <div role="group" aria-label={labels.group} data-sheet-stepper className="flex items-center gap-1">
      {prevHref !== null ? (
        <Button asChild variant="ghost" size="sm">
          <Link href={prevHref} scroll={false} className="plain" data-sheet-step="previous">
            {labels.previous}
          </Link>
        </Button>
      ) : null}
      {nextHref !== null ? (
        <Button asChild variant="ghost" size="sm">
          <Link href={nextHref} scroll={false} className="plain" data-sheet-step="next">
            {labels.next}
          </Link>
        </Button>
      ) : null}
    </div>
  )
}
