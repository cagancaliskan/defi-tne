/* The alerts inbox's grouping — pure, no JSX, no database (24 Sep 2026).

   WHY GROUP. The founder: the alerts page must be "fucking simple to use, even a dumbass must
   be able to use". The seed shows the tiring part: one commitment carries up to three open
   alerts that say nearly the same thing ("likely to strand", "likely to strand and ends in
   ninety days", "end date close"). A reader decides once per COMMITMENT, not once per alert
   row, so the inbox shows one row per thing that needs you:

     · the key is the commitment, or — for an alert with none — its subject (the data
       sources, the list prices, the models you use, your usage);
     · the headline is the group's most serious alert (`TYPE_RANK`, lowest first);
     · `also` names the group's other open types, in rank order, once each;
     · `ids` are the open alerts the group's one "Got it" acknowledges — never a suppressed
       or an already-seen one, and at most fifty (the action's own cap);
     · urgent groups first, then by headline rank, then the newest.

   An alert is OPEN when it is neither acknowledged nor suppressed — the same set the inbox
   bell lists (lib/queries/inbox.ts). Everything else is "earlier", newest first.

   The instants compare as strings: every one arrives through `toIso`
   (lib/queries/auth/sql.ts), which always writes `YYYY-MM-DDTHH:MM:SS.mmmZ`. */
import { ALERT_TYPE, type AlertType } from '@/domain/enums'
import type { AlertRow } from '@/lib/queries/register/governance'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'

/** What an alert is about when it names no commitment — and `commitment` when it does. */
export type AlertSubject = 'commitment' | 'sources' | 'prices' | 'models' | 'usage'

/** Which "Open …" button a row carries (`alerts.open.<kind>`). The models a reader uses are
 *  priced on the price page, so `models` opens `prices`. */
export type AlertOpenKind = 'commitment' | 'sources' | 'prices' | 'usage'

/** Lowest first: the headline of a group is its lowest-ranked open alert. */
export const TYPE_RANK: Record<AlertType, number> = {
  strand_lock_imminent: 0,
  strand_risk_critical: 1,
  strand_risk_opened: 2,
  commitment_expiring: 3,
  run_rate_break: 4,
  ingest_stale: 5,
  price_change_detected: 6,
  substitution_signal: 7,
}

export function isAlertType(v: string): v is AlertType {
  return (ALERT_TYPE as readonly string[]).includes(v)
}

/** A type the enum does not know sorts after every known one rather than throwing: the page
 *  must still render the row it cannot rank. */
export function rankOf(type: string): number {
  return isAlertType(type) ? TYPE_RANK[type] : ALERT_TYPE.length
}

const SUBJECT_OF_TYPE: Partial<Record<AlertType, AlertSubject>> = {
  ingest_stale: 'sources',
  price_change_detected: 'prices',
  substitution_signal: 'models',
  run_rate_break: 'usage',
}

type AlertLike = Pick<AlertRow, 'id' | 'alertType' | 'commitmentId' | 'commitmentLabel' | 'severity' | 'firedAt' | 'suppressedReason' | 'acknowledgedAt'>

/** A commitment wins; otherwise the type names the subject; anything else is an unlinked
 *  commitment alert. */
export function subjectOf(a: Pick<AlertLike, 'alertType' | 'commitmentId'>): AlertSubject {
  if (a.commitmentId) return 'commitment'
  return (isAlertType(a.alertType) ? SUBJECT_OF_TYPE[a.alertType] : undefined) ?? 'commitment'
}

/** Where "Open …" leads. Every path comes from lib/routes.ts (CLAUDE.md rule 11).
 *
 *  WAVE 3 (W3-L5, 26 Sep 2026; w3-register.md §4.8). /register/price and /register/consumption
 *  retire into Spend at the batch's closing gate, so their alerts land where their content
 *  lives now — one hop, never through a 308: a list price that moved on your mix is Spend's
 *  "Upcoming list-price changes", and usage off its track is Spend (a commitment's own usage is
 *  its record, which `commitment` already opens). A billing source is Settings › Connections
 *  (W4, B1-R). */
export function targetOf(subject: AlertSubject, commitmentId: string | null): string {
  switch (subject) {
    case 'commitment':
      return commitmentId ? routes.register.commitment(commitmentId) : routes.register.commitments
    case 'sources':
      return settingsHref('connections')
    case 'prices':
    case 'models':
    case 'usage':
      return routes.register.spend
  }
}

export function openKindOf(subject: AlertSubject): AlertOpenKind {
  return subject === 'models' ? 'prices' : subject
}

export function isOpen(a: Pick<AlertLike, 'acknowledgedAt' | 'suppressedReason'>): boolean {
  return a.acknowledgedAt === null && a.suppressedReason === null
}

const newestFirst = (x: Pick<AlertLike, 'firedAt'>, y: Pick<AlertLike, 'firedAt'>) => (x.firedAt < y.firedAt ? 1 : x.firedAt > y.firedAt ? -1 : 0)

/** Open (neither acknowledged nor suppressed) and earlier (the rest, newest first). */
export function partition<T extends AlertLike>(alerts: readonly T[]): { open: T[]; earlier: T[] } {
  const open: T[] = []
  const earlier: T[] = []
  for (const a of alerts) (isOpen(a) ? open : earlier).push(a)
  return { open, earlier: earlier.sort(newestFirst) }
}

/* HOW OFTEN A TYPE MAY REPEAT, IN WORDS (the "How alerts work" fold). `alert_rule.cooldown_hours`
   read raw gave "once every 0 hours" for price changes (one alert per price event, no window)
   and "once every 8,760 hours" for the lock date. So: no window is its own sentence, a year or
   more is "sent once" (the lock-date warning fires once per commitment), a day is
   "once a day", any other whole number of days is said in days, and only what is left is said
   in hours. The message key and the one number it takes; the page formats the number. */
export type CooldownPhrase =
  | { key: 'cooldownEach'; n: null }
  | { key: 'cooldownOnce'; n: null }
  | { key: 'cooldownDaily'; n: null }
  | { key: 'cooldownDays'; n: number }
  | { key: 'cooldown'; n: number }

export function cooldownPhrase(hours: number): CooldownPhrase {
  if (hours <= 0) return { key: 'cooldownEach', n: null }
  if (hours >= 8760) return { key: 'cooldownOnce', n: null }
  if (hours === 24) return { key: 'cooldownDaily', n: null }
  if (hours % 24 === 0) return { key: 'cooldownDays', n: hours / 24 }
  return { key: 'cooldown', n: hours }
}

/** The most alerts one "Got it" acknowledges — the action's schema refuses more. */
export const ACK_CAP = 50

export type AlertGroup<T extends AlertLike = AlertLike> = {
  /** The commitment id, or `subject:<subject>` for an alert with none. */
  key: string
  subject: AlertSubject
  target: string
  openKind: AlertOpenKind
  /** The group's most serious open alert: lowest rank, then newest. */
  head: T
  /** The other open types in the group, in rank order, without the headline's. */
  also: string[]
  /** The open alerts "Got it" acknowledges, newest first, at most ACK_CAP. */
  ids: string[]
  /** Any open alert in the group is critical. */
  urgent: boolean
  /** The newest `firedAt` in the group. */
  latest: string
  /** The commitment's label, when the group is a commitment that has one. */
  label: string | null
}

/** One group per commitment (or subject), urgent first, then headline rank, then newest.
 *  Anything that is not open is ignored here, so a suppressed or already-seen alert can never
 *  reach a group's `ids`, whatever the caller passes. */
export function groupOpen<T extends AlertLike>(alerts: readonly T[]): AlertGroup<T>[] {
  const buckets = new Map<string, T[]>()
  for (const a of alerts) {
    if (!isOpen(a)) continue
    const key = a.commitmentId ?? `subject:${subjectOf(a)}`
    const list = buckets.get(key)
    if (list) list.push(a)
    else buckets.set(key, [a])
  }

  const groups: AlertGroup<T>[] = []
  for (const [key, list] of buckets) {
    const byNewest = [...list].sort(newestFirst)
    const head = [...byNewest].sort((x, y) => rankOf(x.alertType) - rankOf(y.alertType))[0]
    const also = [...new Set(list.map((a) => a.alertType))]
      .filter((t) => t !== head.alertType)
      .sort((x, y) => rankOf(x) - rankOf(y) || (x < y ? -1 : x > y ? 1 : 0))
    const subject = subjectOf(head)
    groups.push({
      key,
      subject,
      target: targetOf(subject, head.commitmentId),
      openKind: openKindOf(subject),
      head,
      also,
      ids: byNewest.slice(0, ACK_CAP).map((a) => a.id),
      urgent: list.some((a) => a.severity === 'critical'),
      latest: byNewest[0].firedAt,
      label: list.find((a) => a.commitmentLabel)?.commitmentLabel ?? null,
    })
  }

  return groups.sort((x, y) => Number(y.urgent) - Number(x.urgent) || rankOf(x.head.alertType) - rankOf(y.head.alertType) || newestFirst({ firedAt: x.latest }, { firedAt: y.latest }))
}
