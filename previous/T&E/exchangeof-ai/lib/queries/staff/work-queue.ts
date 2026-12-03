/* THE STAFF WORK LISTS — one row shape, one order, one entry (Wave 5, W5-C contract,
   26 Sep 2026; w5-staff-lists.md §4.1, DESIGN-DIRECTION T1).

   Every staff seat lands on one list: Desk › Today, Compliance › To do, Index › Today, Admin ›
   Health, Provider › Requests. They are the customer Home's list (`WorkList` + `WorkItem`) with
   staff rows in it, and this file is what the five have in common:

     StaffRow       what a row IS — facts and message keys, never a word a person reads
                    (components/staff/staff-rows.tsx resolves every word, as work-rows.tsx does
                    for Home);
     orderStaff     THE order: halts in force first (oldest first), then late rows (most overdue
                    first), then rows by due time, then rows with no deadline (oldest first);
     countNeeds     "N things need you. M are late." — counts the `counted` rows only;
     stepOf         Previous / Next in a sheet: the neighbours of one row among the rows that
                    open a sheet over the same page;
     staffWorkFor   every list the seat may read, read once per request (`cache()`), so a
                    landing and the staff bell can never disagree on a count (R14, A5 W5-16).

   A ROW IS MINE when this seat holds the verb that acts on it now; it is COUNTED when it is mine
   and not a halt state row (a halt is counted only when a restore request waits on this
   reader). Names are carried only where the seat may read them (A5 §6.2) — the composers
   select, they never hide.

   FROZEN IN THE CONTRACT COMMIT. `StaffRow`, the three pure functions and `staffWorkFor`'s
   signature are what W5-L1..L4 build against; change them only through the integrator. The
   area files behind `staffWorkFor` (lib/queries/staff/{desk,compliance,admin,index-today,
   provider}.ts) are stubs that answer empty lists until their lane fills them, so every list
   is empty at W5-C and fills lane by lane without this file changing. */
import { cache } from 'react'

import { can, mayOpen, providerAreaStatus } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import { pathOf, routes } from '@/lib/routes'
import { adminHealth } from './admin'
import { complianceTodo } from './compliance'
import { deskToday } from './desk'
import { indexToday } from './index-today'
import { providerRequests } from './provider'

/** The five areas with a staff work list. */
export type StaffArea = 'desk' | 'compliance' | 'admin' | 'index' | 'provider'

/** In display order (the shell's area order). */
export const STAFF_AREAS: readonly StaffArea[] = ['desk', 'compliance', 'admin', 'index', 'provider']

/** Each area's list: the landing a row lives on, and what a seat must open to read it. */
export const STAFF_LIST_HREF: Readonly<Record<StaffArea, string>> = {
  desk: routes.desk.root,
  compliance: routes.compliance.root,
  admin: routes.admin.root,
  index: routes.index.root,
  provider: routes.provider.root,
}

/** A message key and its values; every value is already a plain string (a name, a formatted
 *  count or date from lib/fmt) — no digit ever reaches a message (lint:copy). */
export type StaffText = { key: string; vars: Record<string, string> }

export type StaffRow = {
  area: StaffArea
  /** `data-work-row`: 'ask', 'match', 'holds', 'pack', 'outbox' … */
  kind: string
  /** `${kind}:${id}` — `data-work-key`, and the sheet's stepping key. */
  key: string
  /** This seat holds the verb that acts on it now. */
  mine: boolean
  /** Mine and not a halt state row (a halt is counted only when a restore waits on this reader). */
  counted: boolean
  /** A halt in force: sorts first and carries the one chip ("Halt in force"). */
  halt: boolean
  /** ISO deadline, only when the data has one. */
  due: string | null
  /** ISO, halts only: when it was called. */
  since: string | null
  /** ISO, a payout hold's end. */
  until: string | null
  /** "sent 3 days ago" rows (consent answers): a wait, not a deadline. */
  waitingDays: number | null
  /** ISO, a `waitingDays` row's send instant: the absolute behind "sent 3 days ago" (ui-rules §3:
   *  a relative date always has its absolute a hover away). Absent on every other row. */
  sentAt?: string | null
  /** `due` is before `clock().iso()` — set by the composer (`isLate`). */
  late: boolean
  /** ISO: the tiebreak, and the order of rows with no deadline. */
  created: string
  /** Names only when the seat may read them (A5 §6). */
  title: StaffText
  sentence: StaffText
  /** The record: a sheet URL (`routes.<area>.sheet(kind, id)`), or a page for rows without one. */
  href: string
  /** A LINK to the record at its step (`labelKey` resolves the words); null = a link row. Never
   *  a form: no decision is taken from a list (A5 W5-3). */
  action: { labelKey: string; href: string } | null
}

/** The seat's verbs, grant-aware — `can()` bound to a session, never `hasPermission(role, …)`. */
export type May = (p: Permission) => boolean

/** An ISO instant as milliseconds; NaN for anything else. `Date.parse` reads a stored instant —
 *  it is not a clock (rule 4: the clock is `clock()`). */
const at = (iso: string | null): number => (iso === null ? Number.NaN : Date.parse(iso))

/** True when `due` is an instant strictly before `now` (both ISO; a missing or unreadable
 *  deadline is never late). The composers set `StaffRow.late` with it. */
export function isLate(due: string | null, now: string): boolean {
  const d = at(due)
  const n = at(now)
  return Number.isFinite(d) && Number.isFinite(n) && d < n
}

/** The row's band in the order: 0 halts, 1 late, 2 due, 3 no deadline. */
function band(r: StaffRow): 0 | 1 | 2 | 3 {
  if (r.halt) return 0
  if (r.late) return 1
  if (r.due !== null) return 2
  return 3
}

/** Ascending by instant, an unreadable or missing one last. */
function byInstant(a: string | null, b: string | null): number {
  const x = at(a)
  const y = at(b)
  if (Number.isFinite(x) && Number.isFinite(y)) return x - y
  if (Number.isFinite(x)) return -1
  if (Number.isFinite(y)) return 1
  return 0
}

/** THE order (A5 §4.1): halts (since, oldest first) → late (due, most overdue first) → due
 *  (soonest first) → no deadline (created, oldest first); then `created`, then `key`, so two
 *  renders of the same facts always agree. A new array; the input is not touched. */
export function orderStaff(rows: readonly StaffRow[]): StaffRow[] {
  return [...rows].sort((a, b) => {
    const ba = band(a)
    const bb = band(b)
    if (ba !== bb) return ba - bb
    const primary = ba === 0 ? byInstant(a.since, b.since) : ba === 3 ? 0 : byInstant(a.due, b.due)
    if (primary !== 0) return primary
    const made = byInstant(a.created, b.created)
    if (made !== 0) return made
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
  })
}

/** "N things need you. M are late." — the counted rows, and those of them that are late. The
 *  bell's count is the sum of this over the seat's lists (R14). */
export function countNeeds(rows: readonly StaffRow[]): { n: number; late: number } {
  let n = 0
  let late = 0
  for (const r of rows) {
    if (!r.counted) continue
    n++
    if (r.late) late++
  }
  return { n, late }
}

/** True when the href opens a sheet (`?sheet=` in its query). */
function opensSheet(href: string): boolean {
  const q = href.indexOf('?')
  if (q === -1) return false
  const query = href.slice(q + 1).split('#')[0] ?? ''
  return new URLSearchParams(query).has('sheet')
}

/** Previous and Next for the sheet open on `key` (A5 §3.3): its neighbours among the rows, IN
 *  THE ORDER GIVEN (pass the list as it is drawn — `orderStaff`'s), that open a sheet over the
 *  same page. A row that opens a page, or a key not in the list, has no neighbours; at either
 *  end the missing side is null (the stepper draws no link there, never a disabled one). */
export function stepOf(rows: readonly StaffRow[], key: string): { prev: StaffRow | null; next: StaffRow | null } {
  const self = rows.find((r) => r.key === key)
  if (!self || !opensSheet(self.href)) return { prev: null, next: null }
  const page = pathOf(self.href)
  const steppable = rows.filter((r) => opensSheet(r.href) && pathOf(r.href) === page)
  const i = steppable.findIndex((r) => r.key === key)
  return { prev: steppable[i - 1] ?? null, next: steppable[i + 1] ?? null }
}

/** Each area's rows for this session: its lane's fetch-then-compose (A5 §4.3–4.7). Looked up at
 *  call time, never at module load: the area files import `isLate` and `mayFor` from here, and a
 *  table of their functions built while this module evaluates could read one not yet bound. */
function loaderOf(area: StaffArea): (session: AppSession) => Promise<StaffRow[]> {
  switch (area) {
    case 'desk':
      return deskToday
    case 'compliance':
      return complianceTodo
    case 'admin':
      return adminHealth
    case 'index':
      return indexToday
    case 'provider':
      return providerRequests
  }
}

/** True when the seat may read this area's list: the list's page (`mayOpen` — the area, then
 *  the page's read rule, lib/auth/page-read.ts), or, for the provider portal, which is not a
 *  ruled area, the provider predicate that honours the hold (SEC2-013). */
export function mayReadList(session: AppSession, area: StaffArea): boolean {
  if (area === 'provider') return providerAreaStatus(session) === 'ok'
  return mayOpen(session, STAFF_LIST_HREF[area])
}

const EMPTY = (): Record<StaffArea, StaffRow[]> => ({ desk: [], compliance: [], admin: [], index: [], provider: [] })

/** Every list the seat may read, each in THE order, read once per request. An area the seat
 *  may not read is an empty list, never a refusal: the landing's own gate refuses, and the bell
 *  simply counts nothing there. */
export const staffWorkFor = cache(async (session: AppSession): Promise<Record<StaffArea, StaffRow[]>> => {
  const out = EMPTY()
  const readable = STAFF_AREAS.filter((a) => mayReadList(session, a))
  const lists = await Promise.all(readable.map((a) => loaderOf(a)(session)))
  readable.forEach((a, i) => {
    out[a] = orderStaff(lists[i] ?? [])
  })
  return out
})

/** `can` bound to one session — the `may` every composer takes. */
export function mayFor(session: AppSession): May {
  return (p) => can(session, p)
}
