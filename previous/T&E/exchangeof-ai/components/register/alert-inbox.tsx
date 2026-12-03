/* The alerts inbox's parts (24 Sep 2026): <AlertRow> and <AlertHistory>. <AlertFold> and
   <CaughtUp> went with /register/alerts at B1-R (26 Sep 2026): the open alerts are Home rows.

   The founder, on /register/alerts: "looking bad visually … even a dumbass must be able to
   use". So one row per thing that needs you (the grouping is ./alert-groups.ts), and each row
   answers three questions in the order a reader asks them:

     [icon]  Northwind credits  (urgent)                      [Open commitment] [Got it]
             Likely to go partly unused, and it ends within ninety days.
             Also: ends soon, likely to go unused    2 days ago

   what is it about (the commitment, or the data sources / prices / models / usage), what
   happened (one plain sentence, `alerts.say.<type>`), and what to do (two buttons). The
   type code, the bucket and the cooldown are not on the row: the code rides in `data-code`,
   the rest is in the "How alerts work" fold.

   BUILT ON THE CATALOG, UNMODIFIED (rule 16): shadcn `item` (21st.dev #8669), installed by
   `pnpm exec shadcn add item empty` in the project's radix-nova style. Nothing open is the
   house <EmptyState> since the quiet pass (Wave 1, 24 Sep 2026; DESIGN-DIRECTION §0.14): one
   sentence and one outline button — the stock `Empty` drew an icon in a filled tile and a
   "You're all caught up." title, both on the never list.
   The composition follows #28284 (Item outline + icon + content + actions). Call-site
   classes only: `m-0` on ItemDescription, because `.catalog p { margin:
   revert }` reverts to the browser's 1em, and the small-screen wrap on ItemActions. That
   wrap is `max-sm:pl-[26px]`, not #28284's `pl-12`: the radix-nova icon media is a bare
   16px glyph after a 10px gap, not new-york's 32px tile after 16px, so 26px puts the buttons
   under the sentence instead of 22px to the right of it.

   `.catalog` goes on the WRAPPER (ADR-0007), never on a catalog file: the page wraps the
   ItemGroup in it, and the fold body carries its own.

   NEVER A LINK INSIDE ItemDescription — it underlines a child `<a>`
   (`[&>a]:underline`), and tests/perimeter/no-underlines.test.ts (R4) fails on it.

   THE ONLY COLOUR ON A ROW is the "urgent" chip, and only when an open alert in the group is
   critical (`<StateChip tone="refused">`, the state tokens — rule 6). The icon is grey.

   THE FOLDS ARE NATIVE <details>, closed by default. They open with JavaScript off, which a
   Radix Collapsible's closed content does not (it is not rendered at all). The summary hides
   the UA marker (the chevron is the marker) and takes the house focus outline — the house rule
   names `summary` too since 24 Sep 2026 (app/globals.css).

   A VISIBLE FOCUS ON EVERY LINK (`FOCUS`). The catalog Item and Button carry `outline-none`
   and a `ring-ring/50` focus ring, about 1.6:1 against the page — below the 3:1 WCAG 1.4.11
   asks — and `outline-none` is a utility, so it beats the house `a:focus-visible` outline in
   `@layer base`. The call sites add the house outline back (`outline-solid` is the part that
   matters: after `outline-none`, `outline-2` alone resolves to no outline at all), and since
   24 Sep 2026 an unlayered rule in app/globals.css gives every catalog Button and Item —
   "Got it" included — the same 2px foreground outline.

   A server component: `ActionButton` is the client island, handed the Server Action by
   reference. "Got it" has no `confirm` — acknowledging changes nothing but the list, so one
   press does it, and it renders only for a seat holding `register.alert.prefs`. */
import type { ReactNode } from 'react'
import {
  Activity,
  CalendarClock,
  Hourglass,
  Shuffle,
  Tag,
  TrendingDown,
  TriangleAlert,
  Unplug,
  type LucideIcon,
} from 'lucide-react'

import { Relative, type RelativeLabels } from '@/components/app/relative'
import { StateChip } from '@/components/figure'
import { ActionButton } from '@/components/register/action-button'
import type { BannerLabels } from '@/components/register/form'
import { Button } from '@/components/ui/button'
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item'
import type { AlertType } from '@/domain/enums'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { acknowledgeAlertAction } from '@/lib/actions/register/alerts'
import { isAlertType, type AlertGroup } from './alert-groups'

/** The house focus outline (app/globals.css), put back on a catalog control whose own
 *  `outline-none` would otherwise remove it. Call-site classes only; the catalog file is not
 *  edited (rule 16). */
export const FOCUS = 'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

/** A message with one `{slot}` placeholder around a rendered part — "Seen 2 days ago" /
 *  "2 gün önce görüldü": the language decides where the time or the date sits, so the
 *  template does (the same split as components/app/inbox-bell.tsx). The template comes from
 *  `t.raw`, so next-intl never formats a placeholder it has no value for. */
export function around(template: string, slot: string, part: ReactNode): ReactNode {
  const [before, after = ''] = template.split(`{${slot}}`)
  return (
    <>
      {before}
      {part}
      {after}
    </>
  )
}

/** One grey glyph per headline type — a picture of what happened, never a state. Exported for
 *  Home's alert rows (components/app/work-rows.tsx), so an alert looks the same in both places. */
export const ICON: Record<AlertType, LucideIcon> = {
  strand_lock_imminent: Hourglass,
  strand_risk_critical: TriangleAlert,
  strand_risk_opened: TrendingDown,
  commitment_expiring: CalendarClock,
  run_rate_break: Activity,
  ingest_stale: Unplug,
  price_change_detected: Tag,
  substitution_signal: Shuffle,
}

/** The row's words, resolved by the page (every `t()` stays where the key scan reads it). */
export type AlertRowLabels = {
  /** The commitment's label, or the subject's name. */
  title: string
  /** `alerts.say.<head type>`. */
  sentence: string
  /** `alerts.also` with the other types' short names, or null when there are none. */
  also: string | null
  /** `alerts.severity.critical` — the urgent chip's gloss. */
  urgent: string
  /** `alerts.open.<kind>`. */
  open: string
}

/** What "Got it" needs. Null for a seat without `register.alert.prefs`: no button. */
export type AlertAck = { locale: Locale; label: string; pendingLabel: string; banner: BannerLabels }

export function AlertRow({
  group,
  labels,
  now,
  relative,
  ack,
}: {
  group: AlertGroup
  labels: AlertRowLabels
  /** `clock().iso()` — the relative time is computed from the business clock (rule 4). */
  now: string
  relative: RelativeLabels
  ack: AlertAck | null
}) {
  const Icon = isAlertType(group.head.alertType) ? ICON[group.head.alertType] : TriangleAlert
  return (
    /* `role="listitem"`: the ItemGroup is `role="list"`, and a list whose children are not
       list items is an axe failure (aria-required-children). A prop, not an edit. */
    <Item
      variant="outline"
      role="listitem"
      data-alert-group={group.key}
      data-urgent={group.urgent ? '' : undefined}
      data-code={group.head.alertType}
      data-severity={group.urgent ? 'critical' : group.head.severity}
    >
      <ItemMedia variant="icon">
        <Icon aria-hidden className="text-muted-foreground" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>
          {labels.title}
          {group.urgent ? <StateChip code="critical" gloss={labels.urgent} tone="refused" /> : null}
        </ItemTitle>
        <ItemDescription className="m-0">{labels.sentence}</ItemDescription>
        <p className="m-0 flex flex-wrap gap-x-3 text-caption text-muted-foreground">
          {labels.also ? <span>{labels.also}</span> : null}
          <Relative iso={group.latest} now={now} labels={relative} />
        </p>
      </ItemContent>
      <ItemActions className="max-sm:basis-full max-sm:pl-[26px]">
        <Button asChild size="sm" variant="outline" className={FOCUS}>
          <Link href={group.target}>{labels.open}</Link>
        </Button>
        {ack ? (
          <ActionButton
            action={acknowledgeAlertAction}
            locale={ack.locale}
            hidden={{ alertIds: group.ids.join(',') }}
            label={ack.label}
            pendingLabel={ack.pendingLabel}
            banner={ack.banner}
            variant="outline"
          />
        ) : null}
      </ItemActions>
    </Item>
  )
}

/* <AlertHistory> — the body of Reports' closed "Alerts" fold (W3-L5, 26 Sep 2026; w3-register.md
   §4.7, W3-D14). /register/alerts retires into Home (the open alerts are Home rows and the bell)
   at the batch's closing gate, and what else it held comes here, unchanged in substance: the
   earlier alerts — seen, or noticed and not sent, with the reason in words (the desk-engagement
   suppression among them) — and how alerts work, each type with its cooldown in words. The
   weekly summaries it listed are rows of the Reports table now.

   Two groups under a 14px heading each, inside the one fold; nothing here is a control but the
   earlier alerts' own links, each back to its subject (alert-groups.ts `targetOf`). The caller
   resolves every word (its `t()` calls stay where the key scan reads them) and every href. The
   type code rides in `data-code` and the cooldown buckets in `data-buckets` — never on screen.
   The list scrolls inside the fold past a screenful; its rows are links, so the scroll region
   is reachable by keyboard. */

/** One earlier alert, resolved by the caller. */
export type EarlierAlertLine = {
  id: string
  href: string
  code: string
  severity: string
  /** The commitment's label, or the subject's name. */
  title: string
  /** `alerts.say.<type>`. */
  sentence: string
  /** "Seen 2 days ago", or why it was not sent; null for neither. */
  note: ReactNode | null
}

/** One alert type, in words. */
export type AlertTypeLine = { type: string; name: string; trigger: string; channel: string; cooldown: string | null; buckets: string }

export type AlertHistoryLabels = {
  earlier: string
  earlierEmpty: string
  how: string
  /** The three "what it means" sentences, then the types note. */
  lines: string[]
  typesNote: string
}

export function AlertHistory({ earlier, types, labels }: { earlier: EarlierAlertLine[]; types: AlertTypeLine[]; labels: AlertHistoryLabels }) {
  return (
    <div data-alert-history="" className="flex flex-col gap-5 text-footnote">
      <section data-alert-history-part="earlier" aria-label={labels.earlier}>
        <h3 className="m-0 mb-2">{labels.earlier}</h3>
        {earlier.length === 0 ? (
          <p className="m-0 text-muted-foreground">{labels.earlierEmpty}</p>
        ) : (
          <div className="catalog">
            <ul className="m-0 flex max-h-[26rem] list-none flex-col gap-1 overflow-y-auto p-0">
              {earlier.map((a) => (
                <li key={a.id}>
                  <Item asChild size="sm" data-alert-id={a.id} data-severity={a.severity} data-code={a.code} className={FOCUS}>
                    <Link href={a.href}>
                      <ItemContent>
                        <ItemTitle>{a.title}</ItemTitle>
                        <ItemDescription className="m-0">{a.sentence}</ItemDescription>
                        {a.note ? <p className="m-0 text-caption text-muted-foreground first-letter:uppercase">{a.note}</p> : null}
                      </ItemContent>
                    </Link>
                  </Item>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section data-alert-history-part="how" aria-label={labels.how}>
        <h3 className="m-0 mb-2">{labels.how}</h3>
        <div className="flex flex-col gap-1.5">
          {labels.lines.map((line) => (
            <p key={line} className="m-0">
              {line}
            </p>
          ))}
          <p className="m-0 text-muted-foreground">{labels.typesNote}</p>
        </div>
        <ul className="m-0 mt-3 list-none divide-y divide-border p-0">
          {types.map((x) => (
            <li key={x.type} data-code={x.type} data-buckets={x.buckets} className="py-2.5">
              <span className="block font-medium first-letter:uppercase">{x.name}</span>
              <span className="block">{x.trigger}</span>
              <span className="block text-caption text-muted-foreground first-letter:uppercase">
                {x.channel}
                {x.cooldown ? ` · ${x.cooldown}` : null}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
