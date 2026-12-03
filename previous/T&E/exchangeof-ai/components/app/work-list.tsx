/* <WorkList> — Home's one list of what waits for you (W2 F2; DESIGN-DIRECTION T1, AM-W2-2).

   ONE LIST, UNBOXED (Round 4 · polish §1.3 and §1.7, 11 Oct 2026). It was one `rounded-lg
   border` container capped at 60rem; the rows already carry their hairlines, so the box was a
   second line round the first, and the cap left the actions ending 400px short of the page's
   own. Now the list fills the well: the heading, the rows' words and the "waiting" label start
   at the x the h1 starts at, the row actions end where the PageHeader actions end, and the only
   lines are the hairlines between the parts and between the rows. A row that is a link (Wave
   5's staff lists) hovers with its fill bleeding 12px either side (`-mx-3 px-3`), so the words
   stay on that x while the fill has room; its divider stays at the well's width on the wrapper.

   Its first row is the count, a visible
   `<h2 aria-live="polite">` — "5 things need you." Then the rows that are the reader's, divided
   by hairlines, no gap and no card per row; then, under a muted 40px label "Waiting on someone
   else", the rows that are not (no fill, no button, never counted). `data-work-count` is
   `waitingCount(rows)` — the same number the bell carries (R14).

   AT ZERO THERE IS NO SEPARATE EMPTY BLOCK (DESIGN-DIRECTION §0.14, AM-W2-2 item 6): the heading
   row reads "Nothing needs you." and carries the one outline button (`register.home.open`), and
   the container carries `data-work-all-set`. No icon, no title, no celebration — every catalog
   empty state searched (#19367, #28432, #27024, #18266, #26527, #27135, #8245, #29327) is icon +
   title + description, which the never list bans; this one sentence is hand-written.

   The rows are the catalog `ItemGroup`/`Item` (components/app/work-item.tsx); `.catalog` sits on
   this wrapper (ADR-0007), never on the catalog file. Plain component, no hooks: it renders on
   the server for Home.

   WAVE 5 (W5-L1, 26 Sep 2026; w5-staff-lists.md §3.2). The staff landings are this list. Two
   additions, both absent on Home:
     · `after` — 13px muted words OUTSIDE and UNDER the list, never a row: Admin › Health's
       "Everything else ran on time…", To do's concentration and re-verification lines. A fact
       with no decision behind it is not work, so it is not in the list and not in the count;
     · `othersName` names the second group per list — "Waiting on someone else" on Home and the
       work lists, "With the compliance team" for the officers' count rows. */
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { ItemGroup } from '@/components/ui/item'
import { Link } from '@/i18n/navigation'
import type { WorkEntry } from './work-rows'

/** The divided list: the stock group's gaps are removed (`gap-0`, also at the sm size). A row
 *  (the catalog Item, `px-3` as shipped) takes no side padding here, so its words start on the
 *  page's x; a link row's Item, inside its divider wrapper, bleeds its hover fill 12px either
 *  side and keeps the words on the same x (Round 4 §1.7). The bell's list keeps the stock
 *  padding: these are classes on this group, never on the row. */
const GROUP = 'gap-0 has-data-[size=sm]:gap-0 [&>[data-slot=item]]:px-0 [&>[role=listitem]>[data-slot=item]]:-mx-3 [&>[role=listitem]>[data-slot=item]]:w-auto'

export function WorkList({
  entries,
  count,
  heading,
  othersName,
  open,
  status,
  after,
}: {
  /** The rendered rows, in order: the reader's first, then those waiting on someone else. */
  entries: WorkEntry[]
  /** `waitingCount(rows)` — THE count. */
  count: number
  /** The count in words (`register.home.needs*`). */
  heading: string
  /** "Waiting on someone else" (`common.work.othersName`). */
  othersName: string
  /** At zero, the one way on (`register.home.open`): Market, Spend or Commitments. */
  open?: { label: string; href: string } | null
  /** A line under the heading when the list may be short (`common.inbox.partial`). */
  status?: ReactNode
  /** Wave 5: muted words under the container, outside it (never a row, never counted). */
  after?: ReactNode
}) {
  const mine = entries.filter((e) => e.mine || e.kind === 'setup_more')
  const others = entries.filter((e) => !e.mine && e.kind !== 'setup_more')
  const empty = count === 0

  return (
    <>
      <section
        data-work-list
        data-template="work-list"
        data-work-count={count}
        data-work-all-set={empty ? '' : undefined}
        aria-labelledby="work-h"
        /* `divide-y`: one hairline between each part and the next — the heading row, the rows, the
           "waiting on someone else" label — and none after the last (structure, never a marker). */
        className="catalog divide-y divide-border"
      >
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2">
          <h2 id="work-h" aria-live="polite" className="m-0 text-body font-medium">
            {heading}
          </h2>
          {empty && open ? (
            <Button asChild variant="outline" size="sm">
              <Link href={open.href}>{open.label}</Link>
            </Button>
          ) : null}
        </div>

        {status ? (
          <p role="status" className="m-0 py-2 text-footnote text-muted-foreground">
            {status}
          </p>
        ) : null}

        {mine.length > 0 ? (
          <ItemGroup className={GROUP} aria-labelledby="work-h">
            {mine.map((e) => e.node)}
          </ItemGroup>
        ) : null}

        {others.length > 0 ? (
          <>
            <p id="work-others" className="m-0 flex h-10 items-center text-footnote text-muted-foreground">
              {othersName}
            </p>
            <ItemGroup className={GROUP} aria-labelledby="work-others" data-work-others>
              {others.map((e) => e.node)}
            </ItemGroup>
          </>
        ) : null}
      </section>
      {after ? (
        <div data-work-after className="mt-2 flex flex-col gap-1 text-footnote text-muted-foreground">
          {after}
        </div>
      ) : null}
    </>
  )
}
