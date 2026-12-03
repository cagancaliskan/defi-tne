/* <RouteSheet> — a record opened over the page, owned by the URL (plan v4.1 §1.1 "Depth",
   22 Sep 2026).

     /market?i=azure_ptu&sheet=transfer&id=… → the page renders
       <RouteSheet kind="transfer" id={id} closeHref={withQuery(…without sheet/id…)} …>
         <Suspense key={`transfer:${id}`} fallback={<GhostRecord />}><TransferSheet id={id} /></Suspense>
       </RouteSheet>

   THE COMPOSITION IS shadcn Sheet + ScrollArea (the shape of 21st's `shadcnspace/sheet-02`
   without its duplicate primitives — the composition the retired <ThreadSheet> had, deleted
   with debt register #40), with one difference: the sheet is CONTROLLED BY THE URL. It is open because the page
   rendered it; it closes by navigating to `closeHref`. That is what makes a record
   bookmarkable, back-button-closable and shareable — the reason record pages became sheets
   (plan §0.3, founder decision 3).

   WHY `useTransition` AND `open={!closing}`. Closing is a `router.replace`, a server round
   trip. With `open` pinned to true until the new RSC removes this component, Escape would be
   a no-op for that whole round trip. `closing` flips the moment the navigation starts, so
   the sheet animates out at once while the page underneath catches up. `scroll: false`:
   closing a sheet must not jump the page (plan §0.2 fact 8 — a search-param change scrolls
   to top when the segment top is off-screen).

   FOCUS RETURN IS DETERMINISTIC (WCAG 2.4.3). Radix returns focus to the element that was
   focused when it opened — but a URL-opened sheet has no trigger: it may have been opened by
   a row link that the navigation re-rendered, by the inbox, or by a pasted URL. So
   `onCloseAutoFocus` is prevented and focus goes, in order, to the link in <main> that
   opens THIS record, the inbox trigger, or `#main`.

   THE WIDTH NEEDS A HIGHER-SPECIFICITY CLASS, and this is not a restyle of the primitive
   (rule 16 — `className` is SheetContent's own API, merged by `cn`). The stock content
   carries `data-[side=right]:sm:max-w-sm` and `data-[side=right]:w-3/4` — an attribute
   variant, specificity 0-2-0 — so a plain `sm:max-w-2xl` (0-1-0) is silently ignored, and
   `cn` is not tailwind-merge (lib/utils.ts:1), so order cannot rescue it. Probed against
   tailwindcss 4.3.3 on 22 Sep 2026. Pairing `data-[side=right]` with `data-[slot=…]` (the
   content always carries both) is 0-3-0 and wins without `!important`. The same trap is why
   the retired ThreadSheet's `sm:max-w-xl` never took effect.

   SheetTitle and SheetDescription are always rendered: Radix warns without them and a
   dialog without a name is an axe failure. Content arrives as server-rendered `children`, so
   figures, stamps and chips stay server components.

   WAVE 2 (W2-L5; DESIGN-DIRECTION T3, §0.4, AM-W2-5, AM-W2-9):
     · `title` is a node: a record sheet's title is the record's own name with its one state
       chip on the same row (T3), which the sheet reads inside its own Suspense;
     · `descriptionHidden` keeps the description for the dialog's name and screen readers and
       takes it off the screen (`sr-only`) — a record sheet has no intro line;
     · `footer` / `footerSlot` — a FLOW sheet (Buy, Ask) keeps its one button visible while the
       reader reads: a 64px strip with a hairline above it, OUTSIDE the scroll area, the total
       on the left and the button on the right. A server footer passes `footer`; a client form
       whose button and total follow its own fields passes `footerSlot` and draws them through
       <SheetFooter>, a portal into that strip (the button names its form with `form=`, so it
       submits the form it is not inside). The strip is not drawn while it is empty. Record
       sheets have no footer: their action sits under the next-step sentence (§0.4).

   WAVE 5 (W5-L1, 26 Sep 2026; w5-staff-lists.md §3.3, BUILD-SPEC-W3-7 V10): `stepper` — a staff
   sheet's Previous / Next (components/staff/sheet-stepper.tsx), drawn in the title row,
   right-aligned, before ×. The title keeps the row's first place and wraps before it would
   push the stepper under ×.

   ROUND 4 (polish §1.9, 11 Oct 2026) — one composition for every sheet:
     · `status` — the line under a NAME-ONLY title: the record's one chip and its stamp, at the
       footnote size, muted (`data-sheet-status`). A title no longer carries its chip; the area
       lanes move theirs here;
     · the body is `px-4 md:px-6 pb-8`, and the header takes the same side padding, so the
       title, the status line and the first fact share one x;
     · the footer strip (`[data-sheet-footer]`, `footer` / `footerSlot`) holds the act: at the
       right on a desktop, full width and 44px on a phone, with the phone's safe area under it.
       e2e/fixtures/measure.ts counts it as docked, so a sheet whose act is in the footer is
       measured as one whose act never scrolls away. */
'use client'

import { XIcon } from 'lucide-react'
import { createContext, useContext, useState, useTransition, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useRouter } from '@/i18n/navigation'

const WIDE = 'data-[side=right]:data-[slot=sheet-content]:w-full data-[side=right]:data-[slot=sheet-content]:sm:max-w-2xl'

/** `a[href*="sheet=transfer&id=…"]` with both values escaped for a quoted CSS string. An
 *  id-less sheet (`activity`, 23 Sep 2026) is opened by a link that carries `sheet=<kind>` and
 *  no `id` — matched without assuming where `sheet` falls in the query. */
function openerSelector(kind: string, id: string): string {
  const q = (s: string) => s.replace(/["\\]/g, '\\$&')
  if (id === '') return `main a[href*="sheet=${q(kind)}"]:not([href*="id="])`
  return `main a[href*="sheet=${q(kind)}&id=${q(id)}"]`
}

/** The footer strip of the sheet this form sits in: `undefined` outside a sheet that has one
 *  (the form draws its footer in place), `null` until the strip has mounted. */
const FooterSlot = createContext<HTMLElement | null | undefined>(undefined)

/** A flow form's footer — its total and its button — drawn into the sheet's footer strip when
 *  the sheet has one (`footerSlot`), in place otherwise. */
export function SheetFooter({ children }: { children: ReactNode }) {
  const slot = useContext(FooterSlot)
  if (slot === undefined) return <>{children}</>
  return slot ? createPortal(children, slot) : null
}

export function RouteSheet({
  kind,
  id,
  closeHref,
  title,
  description,
  descriptionHidden = false,
  closeLabel,
  children,
  footer,
  footerSlot = false,
  stepper,
  status,
  className = '',
}: {
  /** The `sheet=` value — `transfer`, `request`, `activity`. Also finds the opener for focus return. */
  kind: string
  /** The `id=` value; `''` for a sheet that has none (`activity`). */
  id: string
  /** The page's URL without `sheet`/`id`, built with `withQuery` from lib/routes.ts. */
  closeHref: string
  /** The sheet's name: a word, or a record's name with its one state chip (T3). */
  title: ReactNode
  /** One sentence naming what the sheet holds. Required: Radix warns without it. */
  description: string
  /** Keep the description for the dialog's name, off the screen (`sr-only`). */
  descriptionHidden?: boolean
  /** The close button's accessible name — `common.sheet.close`. */
  closeLabel: string
  children: ReactNode
  /** A server-rendered footer strip, outside the scroll area (flow sheets only). */
  footer?: ReactNode
  /** A footer strip that client forms fill through <SheetFooter> (flow sheets only). */
  footerSlot?: boolean
  /** A staff sheet's Previous / Next, in the title row before × (Wave 5). */
  stepper?: ReactNode
  /** The line under a name-only title: the record's chip and stamp, muted (Round 4 §1.9). */
  status?: ReactNode
  className?: string
}) {
  const router = useRouter()
  const [closing, startClose] = useTransition()
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const hasFooter = footer !== undefined || footerSlot

  return (
    <Sheet
      open={!closing}
      onOpenChange={(open) => {
        if (!open) startClose(() => router.replace(closeHref, { scroll: false }))
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={false}
        data-route-sheet={kind}
        className={`${WIDE} ${className}`.trim()}
        /* Open on the TITLE, not on the first control (23 Sep 2026). Radix focuses the first
           tabbable that is not a link, so a sheet opened on its first button — the transfer
           sheet's Withdraw, the activity chart's scroll region, which then drew its focus ring
           as a box round the chart. The title is where a reader starts (APG dialog: a static
           element at the top when the content is long); Tab moves on to the first control. */
        onOpenAutoFocus={(e) => {
          const heading = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>('[data-slot="sheet-title"]')
          if (!heading) return
          e.preventDefault()
          heading.focus()
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          const target =
            document.querySelector<HTMLElement>(openerSelector(kind, id)) ??
            document.querySelector<HTMLElement>('[data-inbox-trigger]') ??
            document.getElementById('main')
          target?.focus()
        }}
      >
        <FooterSlot.Provider value={footerSlot ? slot : undefined}>
          <ScrollArea className={hasFooter ? 'min-h-0 flex-1' : 'h-full min-h-0'}>
            <SheetHeader className="pr-12 md:pl-6">
              {stepper ? (
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <SheetTitle tabIndex={-1} className="min-w-0 outline-none">{title}</SheetTitle>
                  <div className="-my-1 shrink-0">{stepper}</div>
                </div>
              ) : (
                <SheetTitle tabIndex={-1} className="outline-none">{title}</SheetTitle>
              )}
              {status ? (
                <div data-sheet-status="" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-footnote text-muted-foreground">
                  {status}
                </div>
              ) : null}
              <SheetDescription className={descriptionHidden ? 'sr-only' : undefined}>{description}</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-8 md:px-6">{children}</div>
          </ScrollArea>
          {hasFooter ? (
            /* 64px, a neutral hairline above, never drawn empty (`empty:hidden`). The stock
               content is a flex column with gap-4; `-mt-4` puts the hairline on the scroll
               area's edge instead of 16px under it. Round 4 §1.9: the act sits at the right
               (`justify-end`); on a phone a button that is the strip's own child takes the full
               width and the 44px thumb height, wrapping under a sentence beside it, and the
               strip pads the home indicator's safe area. */
            <div
              ref={setSlot}
              data-sheet-footer=""
              className="-mt-4 flex min-h-16 shrink-0 flex-wrap items-center justify-end gap-3 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] empty:hidden md:px-6 max-md:[&>[data-slot=button]]:h-11 max-md:[&>[data-slot=button]]:w-full"
            >
              {footer}
            </div>
          ) : null}
        </FooterSlot.Provider>
        <SheetClose asChild>
          <Button variant="ghost" size="icon-sm" className="absolute top-3 right-3" aria-label={closeLabel}>
            <XIcon aria-hidden />
          </Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  )
}
