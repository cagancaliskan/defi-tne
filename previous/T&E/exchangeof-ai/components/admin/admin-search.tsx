/* <AdminSearch> — "Find an organisation" and "Find a person" (Wave 6, W6-L3, 26 Sep 2026;
   BUILD-SPEC-W3-7 V15 and §8.2; founder Q-F2: "a search box, never an unfiltered list").

     Find an organisation [ north                                ] [Find]
     Part of its name. Each search is recorded.                         (13 muted)

   LP-3's search as built (A6 §11: "keep LP-3's search as built, moved into Organisations ›
   People"): a label, one field in the stock input group, one submit, one sentence under it — the
   shape 21st.dev #29850 "Search Input Group" draws, which is the stock
   `components/ui/input-group.tsx` this already composes (searched again 26 Sep 2026: #26737 joins
   the button into the field, #29920 adds a region menu, #1469 is react-aria). What changed is the
   method: the form POSTs to the sealing handler (components/admin/org-search.ts), so the query
   never reaches a URL, and it works with JavaScript off. The field is not refilled from anything
   in the URL — there is nothing there to refill it from — so a search is typed, not replayed.

   THE SUBMIT IS `sr-only` (Round 4 · Part 1, P31/P31p, 11 Oct 2026): Enter in the field sends the
   search, a screen reader still finds "Find" by its name, and nothing is drawn beside the field —
   the page shows one outline act, the header's. e2e/journeys/admin.spec.ts presses Enter.

   No `minLength` on the field: a too-short search reaches the handler and comes back as the
   sentence below, in the page's words, rather than the browser's bubble. */
import { Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { getPathname, Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { ORGS_FIND_PATH, type OrgsSearchScope } from './org-search'

export function AdminSearch({
  locale,
  scope,
  orgId,
  maxLength,
  labels,
  tooShort,
  clearHref,
}: {
  locale: Locale
  scope: OrgsSearchScope
  /** "Find people in …": the organisation the People search is scoped to. */
  orgId?: string | null
  maxLength: number
  labels: { label: string; hint: string; tooShort: string; submit: string; clear: string }
  /** The handler answered "too short" (`?short=1`). */
  tooShort: boolean
  /** Drawn when a search is shown: back to the bare view. */
  clearHref?: string
}) {
  const id = `${scope}-find`
  return (
    <form
      method="post"
      action={getPathname({ locale, href: ORGS_FIND_PATH })}
      role="search"
      className="grid max-w-xl grid-cols-1 gap-1.5"
      data-admin-search={scope}
    >
      <input type="hidden" name="view" value={scope} />
      {orgId ? <input type="hidden" name="org" value={orgId} /> : null}
      <label htmlFor={id} className="text-footnote text-muted-foreground">
        {labels.label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="min-w-0 flex-1">
          <InputGroupAddon>
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput id={id} type="search" name="q" maxLength={maxLength} autoComplete="off" aria-describedby={`${id}-hint`} />
        </InputGroup>
        {/* Enter submits. The button is read out (`sr-only`, off the tab order so no focus stop is
            invisible), not drawn: the page's one drawn act is the header's outline "Create
            organisation", and a field with a button beside it is a second thing to press
            (Round 4 · Part 1, P31/P31p). */}
        <button type="submit" tabIndex={-1} className="sr-only">
          {labels.submit}
        </button>
        {clearHref ? (
          <Button asChild variant="ghost" size="sm">
            <Link href={clearHref} scroll={false}>
              {labels.clear}
            </Link>
          </Button>
        ) : null}
      </div>
      <p id={`${id}-hint`} className="m-0 text-footnote text-muted-foreground" role={tooShort ? 'status' : undefined} data-search-short={tooShort ? '' : undefined}>
        {tooShort ? labels.tooShort : labels.hint}
      </p>
    </form>
  )
}
