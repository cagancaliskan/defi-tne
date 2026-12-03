/* <SettingsGroup> and <SettingsRow> — the T5 row (W4-L1, 26 Sep 2026; w4-settings-front.md §4.1;
   DESIGN-DIRECTION T5, §2.4).

     Company details                                                              [Edit]
     ───────────────────────────────────────────────────────────────────────────────────
     Legal name             Northwind Systems Inc
                            Registration number 5512093
     ───────────────────────────────────────────────────────────────────────────────────
     Registered address     1 Northwind Way, New York 10001, United States

   A GROUP is an h3 (14/600, the base style) with one hairline under it and its one action on the
   right; a ROW is the work-list row's anatomy at 60 px.

   THE ROW READS LIKE A FACT ROW (Round 4 · polish §1.13, 11 Oct 2026): the grammar of
   <KeyValueList> (components/app/key-value-list.tsx) — the label at 13/500 muted (the `.label`
   role, in a 12rem column so a key starts where every key on the page starts), the value at 14
   in the foreground ink, a second line under it at 12 muted (a caption), at most one chip, and one
   outline `sm` button on the right. It used to be the other way round (a 14/500 label over a 13
   muted value), which made a Settings row and a record's fact row two different things. Hairlines
   divide the rows; there is no card per group, no outer box, no number box, and no hover — a fact
   row is not a link. Below 768 px a row stacks: label, then value, then its action.

   COMPOSED FROM THE CATALOG, NOTHING NEW INSTALLED: the stock `Item`, `ItemContent` and
   `ItemActions` (components/ui/item.tsx, 21st #8669) in the row anatomy of 21st #28284 "Item Action
   List", already adopted by DESIGN-DIRECTION §7 and components/app/work-item.tsx. Searched again on
   26 Sep 2026 ("settings page section list navigation with content rows label value action":
   #28284, #29346, #28596, #29418, #28310 — the rest are marketing sections or a card per row).
   `ItemTitle` and `ItemDescription` are NOT used: the first clamps a label to one line (a settings
   label may take three), and the second underlines a child `<a>` (no line, ever). What is ours is
   call-site classes only.

   The section column has no filled button (w4-settings-front.md §1.2): a row's action is an
   outline `sm` Button, and the one filled button of a region belongs to the sheet or the inline
   form it opens. Server component; the only client islands are the controls it is handed. */
import type { ReactNode } from 'react'

import { Item, ItemActions, ItemContent } from '@/components/ui/item'
import { cn } from '@/lib/utils'

/** One group of rows under an h3: "Company details", "Verification", "Company activity". */
export function SettingsGroup({
  name,
  title,
  action,
  children,
  className,
}: {
  /** `data-settings-group`: the group's stable name, for tests and the sweep. */
  name: string
  /** The h3. A group whose section heading already names it passes none, and keeps its action. */
  title?: ReactNode
  /** At most one control, outline `sm`, on the heading's line. */
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section data-settings-group={name} className={cn('mt-8 first:mt-0', className)}>
      {title || action ? (
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border pb-2">
          {title ? <h3>{title}</h3> : <span aria-hidden="true" />}
          {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
        </div>
      ) : null}
      <div role="list">{children}</div>
    </section>
  )
}

/** One fact and its one action. */
export function SettingsRow({
  name,
  label,
  value,
  detail,
  chip,
  action,
}: {
  /** `data-settings-row`: the row's stable name. */
  name: string
  /** What the row is, the `.label` role (13/500 muted). */
  label: ReactNode
  /** Its value, 14 in the foreground ink. */
  value: ReactNode
  /** An optional second line under the value, a muted caption. */
  detail?: ReactNode
  /** At most one chip, after the value — an exception only, never a constant state. */
  chip?: ReactNode
  /** At most one control, outline `sm`. */
  action?: ReactNode
}) {
  return (
    <Item role="listitem" size="sm" data-settings-row={name} className="min-h-[60px] rounded-none border-0 border-b border-border px-0 last:border-b-0">
      <ItemContent className="min-w-0 gap-1 md:flex-row md:items-baseline md:gap-0">
        <div className="label min-w-0 [overflow-wrap:anywhere] md:w-48 md:shrink-0 md:pr-4">{label}</div>
        <div className="min-w-0 flex-1 text-body text-foreground">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 break-words">{value}</span>
            {chip}
          </div>
          {detail ? <div className="mt-0.5 text-caption text-muted-foreground">{detail}</div> : null}
        </div>
      </ItemContent>
      {action ? <ItemActions className="shrink-0 max-md:basis-full">{action}</ItemActions> : null}
    </Item>
  )
}

/** The one line under a section that names who can change it ("{names} can change these."), for a
 *  seat that cannot. 13 muted, no link, no control. */
export function SettingsNote({ children, name }: { children: ReactNode; name: string }) {
  return (
    <p className="mt-4 mb-0 text-footnote text-muted-foreground" data-settings-note={name}>
      {children}
    </p>
  )
}
