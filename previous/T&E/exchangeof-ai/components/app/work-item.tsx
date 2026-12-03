/* <WorkItem> — one row of what waits for you: Home's list and the bell's (W2 F2; DESIGN-DIRECTION
   T1, AM-W2-2).

     [icon]  Title  (urgent)                                              [ Button ]
             One sentence.

   COMPOSED FROM THE CATALOG, NOTHING NEW INSTALLED: the shadcn `Item` family already on disk
   (components/ui/item.tsx, 21st #8669), in the row anatomy of 21st #28284 "Item Action List"
   (icon · title and one sentence · one action). Rejected when searched on 25 Sep 2026: #28596
   and #28573 (a card per row), #27135 (nested interactive rows, amber on a kind, wall-clock
   times), #29964 (a destructive count badge). What is ours is call-site classes only:

     · ONE DIVIDED LIST, never a card per row — the row is `variant="default" size="sm"` with
       `rounded-none border-0 border-b`, and a hairline divides two rows, it marks nothing. On
       Home (components/app/work-list.tsx) the list is unboxed and its words start on the page's
       x (Round 4 §1.7); the bell still frames its list;
     · the sentence is held to the reading measure (`max-w-[68ch]`): a row that fills the well
       must not print a 160-character line;
     · no row hover (a row is not a link) — except in LINK MODE (`href` and no `action`, for
       Wave 5's staff lists), where the whole row is the link and hovers `bg-muted` at the item
       radius tier, 8px (`rounded-md`, Round 4 §1.2); the divider stays square on its wrapper;
     · a row that waits on someone else has no fill and a muted title (a grey fill reads as
       "selected"), no button, and is never counted;
     · at most one chip (urgent), sentence case; one button, or two on an alert group (R13);
     · no link inside `ItemDescription`: the stock class underlines a child `<a>`.

   `when` / `late` are Wave 5's staff slot (112px of words on the right, never red, never a
   chip); Home passes neither. Server component: the only client islands are the buttons it is
   handed.

   WAVE 5 (W5-L1, 26 Sep 2026; w5-staff-lists.md §3.2). Two staff edits, both inert for Home:
     · BELOW `sm` A ROW WITH `when` READS title, sentence, then "One day late ······ [Ask
       provider]": the content takes the whole first line (its basis is the row less the icon
       and its gap, 26px), the `when` words open the second line under the text (`order-3`,
       `pl-[26px]`, left-aligned) and the button sits at its far end (`order-4`, `ml-auto`). A row
       without `when` — every Home row — keeps its button on its own line under the text;
     · `counted` splits two things `mine` used to say at once. `mine` is still "this reader's
       row": the foreground title and the button. `counted` is "in the list's count" and sets
       `data-work-mine`, so `[data-work-mine]` still counts exactly `data-work-count` (the Home
       journey's rule, R14). It defaults to `mine`; only a staff halt row — a fact in force at
       the top of the list, nobody's task — is mine and not counted. */
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'

/** The divided-list row (AM-W2-2 item 1): no radius, no border of its own but the divider. */
const ROW = 'rounded-none border-0 border-b border-border last:border-b-0'

/** The house focus outline, put back on the catalog Item whose own `outline-none` removes it. */
const FOCUS = 'focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground'

export type WorkItemProps = {
  /** `data-work-row`: the row's kind (`funding`, `alerts`, `setup` …), for tests and the sweep. */
  kind: string
  /** `data-work-key`: the row's stable key. */
  rowKey: string
  /** The person can act on it now: counted, foreground. Otherwise it waits on someone else. */
  mine: boolean
  icon: LucideIcon
  /** The title: a plain name, or — on an alert group — the subject as a link (weight, no line). */
  title: ReactNode
  /** At most one chip, beside the title. */
  chip?: ReactNode
  /** One sentence. Never a link inside it. */
  sentence: ReactNode
  /** The row's button(s); absent on a row that waits on someone else. */
  action?: ReactNode
  /** Wave 5 (staff): a few words on the right, "1 day late". Home passes none. */
  when?: ReactNode
  /** Wave 5: the `when` words at 500 foreground instead of muted. Never red. */
  late?: boolean
  /** Link mode (Wave 5): no action, the whole row opens this record. */
  href?: string
  /** Wave 5: in the list's count (`data-work-mine`). Defaults to `mine`. */
  counted?: boolean
}

export function WorkItem({ kind, rowKey, mine, icon: Icon, title, chip, sentence, action, when, late, href, counted = mine }: WorkItemProps) {
  const staffLine = !!when
  const body = (
    <>
      <ItemMedia variant="icon">
        <Icon aria-hidden className="text-muted-foreground" />
      </ItemMedia>
      <ItemContent className={cn('min-w-0 gap-0.5', staffLine && 'max-sm:basis-[calc(100%-26px)]')}>
        <ItemTitle className={cn('text-body font-medium', mine ? 'text-foreground' : 'text-muted-foreground')}>
          {title}
          {chip}
        </ItemTitle>
        <ItemDescription className="m-0 line-clamp-1 max-w-[68ch] text-footnote max-sm:line-clamp-2">{sentence}</ItemDescription>
      </ItemContent>
      {when ? (
        <span
          data-work-when
          className={cn(
            'w-28 shrink-0 text-right text-footnote max-sm:order-3 max-sm:w-auto max-sm:pl-[26px] max-sm:text-left',
            late ? 'font-medium text-foreground' : 'text-muted-foreground',
          )}
        >
          {when}
        </span>
      ) : null}
      {action ? <ItemActions className={staffLine ? 'max-sm:order-4 max-sm:ml-auto' : 'max-sm:basis-full max-sm:pl-[26px]'}>{action}</ItemActions> : null}
    </>
  )

  const data = {
    role: 'listitem' as const,
    'data-work-row': kind,
    'data-work-key': rowKey,
    'data-work-mine': counted ? '' : undefined,
  }

  if (href && !action) {
    // The list item wraps the link, so the link keeps its role; the divider rides on the wrapper.
    return (
      <div className={ROW} {...data}>
        <Item asChild variant="default" size="sm" className={cn('rounded-md border-0', FOCUS, 'hover:bg-muted')}>
          <Link href={href} className="plain">
            {body}
          </Link>
        </Item>
      </div>
    )
  }

  return (
    <Item variant="default" size="sm" className={ROW} {...data}>
      {body}
    </Item>
  )
}
