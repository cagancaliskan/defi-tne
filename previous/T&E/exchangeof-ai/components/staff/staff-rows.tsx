/* <renderStaffRows> — the only place a staff row's words resolve (Wave 5, W5-L1, 26 Sep 2026;
   w5-staff-lists.md §3.2, DESIGN-DIRECTION T1), the mirror of components/app/work-rows.tsx for
   Home. Rows come from lib/queries/staff/work-queue.ts as keys and facts; this turns each into
   the `WorkEntry` that `WorkList` (a landing) and `InboxSheet` (the staff bell) draw:

     · title and sentence from their keys, names as the composer carried them (A5 §6: a composer
       selects what a seat may read — this file never has a name to hide);
     · the `when` slot (112px of words, never red, never a chip): late → "One day late" /
       "{n} days late" / "{n} hours late" at 500 foreground; due → "{n} hours left", "tomorrow",
       "in {n} days" muted (`common.relative.*`); a halt → "since 12 Sep 2026"; a payout hold →
       "until 15:00 UTC" the same day, "until 28 Sep 2026" after it; a consent answer → "sent
       3 days ago" (`common.staff.when.*`). Every number through lib/fmt, never a digit in a
       message; and the words sit in `<time dateTime title>` whenever the row carries the
       instant they are said against (`whenAt`), so the absolute is one hover away (ui-rules §3);
     · the one chip, "Halt in force", on a halt row only (`StateChip`, the refused group);
     · the action: a LINK button to the record at its step — exactly one `default` on a page
       surface (the first COUNTED row that has one), every other `outline sm`, none in the bell;
       none on a row that waits on someone else, which is a link row instead (the whole row opens
       the record); compliance and provider rows come with no action and are link rows.

   A HALT ROW is mine for the eye and not for the count: it leads the list in the foreground with
   its chip — a fact in force, not a wait on someone else — and stays out of "N things need you"
   unless a restore waits on this reader (then the composer counts it). `WorkItem`'s `counted`
   keeps `[data-work-mine]` equal to the list's count.

   NO `<form>`, NO SUBMIT, NO SERVER ACTION — no decision from a list (A5 W5-3;
   tests/perimeter/no-decision-from-list.test.ts). Server module: plain functions that return
   server-rendered nodes. */
import type { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import {
  Activity,
  BadgeCheck,
  Banknote,
  Building2,
  ClipboardCheck,
  Database,
  FileCheck,
  FileSearch,
  Gavel,
  Handshake,
  Hourglass,
  Inbox,
  KeyRound,
  Landmark,
  LineChart,
  ListTodo,
  Mail,
  MailOpen,
  OctagonPause,
  PackageCheck,
  Scale,
  ScrollText,
  Send,
  ShieldAlert,
  Signature,
  TriangleAlert,
  Undo2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

import { WorkItem } from '@/components/app/work-item'
import type { WorkEntry } from '@/components/app/work-rows'
import { StateChip } from '@/components/figure/state-chip'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { isIsoDate } from '@/domain/clock/types'
import { count, date, dateOnly, stamp } from '@/lib/fmt/fmt-v0'
import { bucket, relativeDays } from '@/lib/fmt/relative'
import type { StaffRow } from '@/lib/queries/staff/work-queue'

type Tr = Awaited<ReturnType<typeof getTranslations>>

export type StaffRowsCtx = {
  /** Root-scoped translator (`getTranslations()`): every key a row carries is a full path. */
  t: Tr
  locale: Locale
  /** `clock().iso()` — the `when` words come from the business clock (rule 4). */
  now: string
  /** `page` puts the page's one filled button on the first counted row that has one; `sheet`
   *  (the staff bell) fills none. */
  surface: 'page' | 'sheet'
}

/** The house focus outline on a row's button (work-rows.tsx carries the same). */
const FOCUS = 'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

/** One icon per row kind, the kind's meaning (T1 anatomy: icon · title and sentence · action).
 *  A kind the table does not know takes the list's own icon. */
const ICON: Readonly<Record<string, LucideIcon>> = {
  // Desk › Today (A5 §4.3)
  check: ClipboardCheck,
  ask: Send,
  match: Handshake,
  confirm_wait: Hourglass,
  letter: Mail,
  no_person: UserPlus,
  answer: MailOpen,
  deliver: PackageCheck,
  payout: Banknote,
  payout_held: Hourglass,
  proof: FileCheck,
  print_wait: Hourglass,
  deal: Handshake,
  leads: Users,
  breaks: Scale,
  authority: UserCheck,
  // Compliance › To do (A5 §4.4)
  halt: OctagonPause,
  waitlist: UserPlus,
  kyb: Building2,
  sanctions: ShieldAlert,
  provenance: FileSearch,
  holds: Hourglass,
  tm: Activity,
  appeals: Gavel,
  ladder: Gavel,
  lift: Undo2,
  payouts: Wallet,
  terms: ClipboardCheck,
  // Index › Today (A5 §4.5)
  pub_halt: OctagonPause,
  entity: Landmark,
  pack: PackageCheck,
  pack_missing: Hourglass,
  publish: LineChart,
  hold: Hourglass,
  proposal: ScrollText,
  override: Undo2,
  fallback: Landmark,
  alert: TriangleAlert,
  // Admin › Health (A5 §4.6)
  audit: ScrollText,
  jobs_failed: TriangleAlert,
  jobs_queued: Hourglass,
  outbox: Mail,
  prohibition: BadgeCheck,
  barrier: KeyRound,
  carve_out: Signature,
  ingest: Database,
  // Provider › Requests (A5 §4.7)
  consent: Signature,
  delivery: PackageCheck,
}

/** An ISO instant or date as milliseconds; NaN for anything else. `Date.parse` reads a stored
 *  instant — it is not a clock (rule 4: the clock is the caller's `now`). */
const at = (iso: string): number => Date.parse(iso)

const HOUR_MS = 3_600_000

/** The time of day of an instant, as lib/fmt stamps it ("15:00 UTC"): the words after the date. */
function timeOfDay(iso: string): string {
  return stamp(iso).split(' ').slice(3).join(' ')
}

/** The `when` words for a row, and whether they are the late ones; null when the row has none. */
export function whenOf(row: StaffRow, ctx: Pick<StaffRowsCtx, 't' | 'now'>): { text: string; late: boolean } | null {
  const { t, now } = ctx
  if (row.halt && row.since) return { text: t('common.staff.when.since', { date: date(row.since) }), late: false }
  if (row.until) {
    const sameDay = relativeDays(row.until, now) === 0
    return { text: t('common.staff.when.until', { time: sameDay ? timeOfDay(row.until) : date(row.until) }), late: row.late }
  }
  if (row.waitingDays !== null) {
    const d = row.waitingDays
    const text = d <= 0 ? t('common.staff.when.sentToday') : d === 1 ? t('common.staff.when.sentYesterday') : t('common.staff.when.sentDaysAgo', { n: count(d) })
    return { text, late: row.late }
  }
  if (row.due) {
    const gap = at(row.due) - at(now)
    if (!Number.isFinite(gap)) return null
    if (gap < 0) {
      const hours = Math.floor(-gap / HOUR_MS)
      if (hours < 24) return { text: hours <= 1 ? t('common.staff.when.lateOneHour') : t('common.staff.when.lateHours', { n: count(hours) }), late: true }
      const days = Math.floor(hours / 24)
      return { text: days === 1 ? t('common.staff.when.lateOneDay') : t('common.staff.when.lateDays', { n: count(days) }), late: true }
    }
    const hours = Math.floor(gap / HOUR_MS)
    if (hours < 24) return { text: hours <= 1 ? t('common.staff.when.leftOneHour') : t('common.staff.when.leftHours', { n: count(hours) }), late: row.late }
    // A day or more ahead: the calendar words Home uses ("tomorrow", "in 3 days").
    const { key, value } = bucket(relativeDays(row.due, now))
    return { text: t(`common.relative.${key}`, { value: count(value) }), late: row.late }
  }
  return null
}

/** The instant a row's `when` words are said against — the branch `whenOf` takes, in its order —
 *  or null when there is none to show (a "sent" row whose send instant the composer did not carry). */
export function whenAt(row: StaffRow): string | null {
  if (row.halt && row.since) return row.since
  if (row.until) return row.until
  if (row.waitingDays !== null) return row.sentAt ?? null
  return row.due
}

/** The `when` words with their absolute a hover away (ui-rules §3, components/app/relative.tsx):
 *  `<time dateTime title>`, which is also what the smoke sweep's `relativeStrings` reads. */
export function whenNode(text: string, iso: string | null): ReactNode {
  if (!iso) return text
  return (
    <time dateTime={iso} title={isIsoDate(iso) ? dateOnly(iso) : stamp(iso)}>
      {text}
    </time>
  )
}

/** The rows, in the order given (`orderStaff`'s), as `WorkList` entries. */
export function renderStaffRows(rows: readonly StaffRow[], ctx: StaffRowsCtx): WorkEntry[] {
  const { t } = ctx
  let filled = ctx.surface !== 'page'

  return rows.map((r) => {
    const title = t(r.title.key, r.title.vars)
    const sentence = t(r.sentence.key, r.sentence.vars)
    const when = whenOf(r, ctx)
    // A halt leads the list for the eye; the count is the composer's `counted`.
    const shown = r.mine || r.halt
    let action: ReactNode = undefined
    if (r.mine && r.action) {
      const variant = !filled && r.counted ? 'default' : 'outline'
      if (variant === 'default') filled = true
      action = (
        <Button asChild size="sm" variant={variant} className={FOCUS}>
          <Link href={r.action.href} data-work-action={r.kind}>
            {t(r.action.labelKey)}
          </Link>
        </Button>
      )
    }
    const chip = r.halt ? <StateChip code="halt_in_force" gloss={t('common.staff.chip.halt')} tone="refused" /> : undefined
    return {
      key: r.key,
      kind: r.kind,
      name: title,
      mine: shown,
      node: (
        <WorkItem
          key={r.key}
          kind={r.kind}
          rowKey={r.key}
          mine={shown}
          counted={r.counted}
          icon={ICON[r.kind] ?? (r.area === 'provider' ? Inbox : ListTodo)}
          title={title}
          chip={chip}
          sentence={sentence}
          action={action}
          when={when ? whenNode(when.text, whenAt(r)) : undefined}
          late={when?.late}
          // No action, or not this reader's to act on: the whole row opens the record.
          href={action ? undefined : r.href}
        />
      ),
    }
  })
}

/** The list's count row: "5 things need you. One is late." (`common.staff.head.*`,
 *  `common.staff.late.*`; the late sentence only when some are late). */
export function staffHeading(t: Tr, locale: Locale, need: { n: number; late: number }): string {
  void locale // every number goes through fmt-v0, which prints the same digits in both locales
  const head = need.n === 0 ? t('common.staff.head.none') : need.n === 1 ? t('common.staff.head.one') : t('common.staff.head.many', { n: count(need.n) })
  if (need.late <= 0) return head
  const late = need.late === 1 ? t('common.staff.late.one') : t('common.staff.late.many', { n: count(need.late) })
  return `${head} ${late}`
}
