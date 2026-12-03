/* PROVIDER › REQUESTS — the rows of `/provider` (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md
   §4.7, §5.9).

   Read under `asProvider` (RLS on the provider's own rows): lib/queries/provider/requests.ts.

     fetchProviderFacts(session)              the consent requests addressed to this provider,
                                              the carve-outs waiting for a signature, and the
                                              colleagues who can act on each — every word a row
                                              carries resolved here (the instrument and region
                                              by name, the units through lib/fmt, the names
                                              joined the language's way);
     composeProviderRequests(facts, may, now) PURE. Every row is a LINK row — a provider's
                                              decision is a signature in writing next to the
                                              letter it signs, never a button on a list (A5
                                              W5-3) — to `routes.provider.sheet('request', id)`
                                              (a carve-out to Your record's carve-outs fold);
     providerRequests(session)                the two together: what `staffWorkFor` calls.

   WHOSE ROW. A request `sent` is the NAMED AUTHORITY's alone (19 §5): mine when this seat holds
   `provider.consent.sign` and is that person, active and verified on the register; for anyone
   else it waits, naming them ("Jane Park can answer this."). A consented request whose slice is
   still `consented` is a delivery to record: mine for a seat holding
   `provider.execution.confirm`; for the others it names the colleagues who hold it. Nobody who
   can act: "Nobody in your company can do this yet." A refused, expired or delivered request is
   not work and is not drawn.

   A seller or buyer never appears on a row — not even as a verification word (A5 §6.2). The
   title is the transfer's own words, "{instrument} · {region} · {units}", through
   `provider.requests.row.title` ("{name}", added at the W5 closing gate). */
import { getLocale, getTranslations } from 'next-intl/server'

import type { Locale } from '@/i18n/routing'
import { PERMS } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { executionDeadline } from '@/domain/lifecycle'
import { count, dateOnly, num } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { carveOutsPage } from '@/lib/queries/provider/carve-outs'
import { carveOutRequestIds, colleaguesOf, requestRows } from '@/lib/queries/provider/requests'
import { routes, withQuery } from '@/lib/routes'
import { instrumentLabel, regionLabel } from '@/lib/ui/labels'
import { isLate, mayFor, type May, type StaffRow, type StaffText } from './work-queue'

/** What Requests is built from. Every string is already the reader's word. */
export type ProviderFacts = {
  requests: {
    id: string
    /** "Azure PTU · West Europe · 100 PTU-months". */
    title: string
    kind: 'consent' | 'delivery'
    sentAt: string
    daysSinceSent: number
    /** "11 Feb 2027", or '—' when the listing named no date. */
    transferBy: string
    /** ISO-Z, the end of the delivery window's last business day (deliveries only). */
    windowEnds: string | null
    /** This seat is the named authority who can answer it. */
    authorityIsMe: boolean
    /** The named authority, when anyone can answer it at all. */
    authority: string | null
    /** The consent was recorded under the provider's standing carve-out (0609): nothing was asked. */
    carveOut: boolean
  }[]
  /** Colleagues other than this seat who can record a delivery, already joined ("Sam Ito"). */
  deliverers: string
  carveOuts: { id: string; instrument: string; proposedAt: string }[]
}

export const NO_PROVIDER_FACTS: ProviderFacts = { requests: [], deliverers: '', carveOuts: [] }

/** Units as the list reads them: a whole number as a count, a fraction to two places. */
function unitsWords(units: string): string {
  try {
    return count(units)
  } catch {
    return num(units, 2)
  }
}

export async function fetchProviderFacts(session: AppSession): Promise<ProviderFacts> {
  const [t, lang] = await Promise.all([getTranslations(), getLocale() as Promise<Locale>])
  const [rows, colleagues, carve, underCarveOut] = await Promise.all([requestRows(session), colleaguesOf(session), carveOutsPage(session), carveOutRequestIds(session)])

  const deliverers = colleagues.filter((c) => c.userId !== session.userId && PERMS[c.role].includes('provider.execution.confirm')).map((c) => c.name)
  return {
    requests: rows.flatMap((r) => {
      const kind = r.state === 'sent' ? 'consent' : r.state === 'consented' && r.sliceState === 'consented' ? 'delivery' : null
      if (kind === null) return []
      const windowDate = kind === 'delivery' && r.consentedAt ? executionDeadline(r.consentedAt, 'US') : null
      return [
        {
          id: r.consentRequestId,
          title: `${instrumentLabel(t, r.instrument)} · ${regionLabel(t, r.region)} · ${unitsWords(r.units)} ${r.unit}`,
          kind,
          sentAt: r.sentAt,
          daysSinceSent: r.daysSinceSent,
          transferBy: r.transferBy ? dateOnly(r.transferBy) : '—',
          windowEnds: windowDate ? `${windowDate}T23:59:59.000Z` : null,
          authorityIsMe: r.authorityAnswers && r.authorityUserId === session.userId,
          authority: r.authorityAnswers ? r.authorityName : null,
          carveOut: underCarveOut.has(r.consentRequestId),
        },
      ]
    }),
    deliverers: listOf(deliverers, lang),
    carveOuts: carve.proposals
      .filter((p) => p.signedAt === null)
      .map((p) => ({ id: p.id, instrument: p.instrument ? instrumentLabel(t, p.instrument) : t('provider.carveOuts.instrumentAny'), proposedAt: p.proposedAt })),
  }
}

const R = 'provider.requests.row'
const NOBODY = 'common.work.nobody'
/** The transfer's own words as a title (see the header). */
const TITLE = `${R}.title`

export function composeProviderRequests(facts: ProviderFacts, may: May, now: string): StaffRow[] {
  const out: StaffRow[] = []

  for (const r of facts.requests) {
    const href = routes.provider.sheet('request', r.id)
    const mine = r.kind === 'consent' ? may('provider.consent.sign') && r.authorityIsMe : may('provider.execution.confirm')
    // A delivery under the standing carve-out is still the engineer's counted task, so its row keeps
    // the sentence that says what to do (or who can). The carve-out fact is the sheet's
    // (`requests.sheet.recordedByCarveOut`); `r.carveOut` rides in the facts for a combined row
    // sentence ("Recorded under your standing carve-out. Record the delivery."), pending the founder's
    // line and its EN+TR key.
    const sentence: StaffText =
      r.kind === 'consent'
        ? mine
          ? { key: `${R}.consent`, vars: { date: r.transferBy } }
          : r.authority
            ? { key: `${R}.consentOther`, vars: { names: r.authority } }
            : { key: NOBODY, vars: {} }
        : mine
          ? { key: `${R}.delivery`, vars: {} }
          : facts.deliverers
            ? { key: `${R}.deliveryOther`, vars: { names: facts.deliverers } }
            : { key: NOBODY, vars: {} }
    const due = r.kind === 'delivery' ? r.windowEnds : null
    out.push({
      area: 'provider',
      kind: r.kind,
      key: `${r.kind}:${r.id}`,
      mine,
      counted: mine,
      halt: false,
      due,
      since: null,
      until: null,
      // A consent answer waits on the reader ("sent 2 days ago"); it is not a deadline.
      waitingDays: r.kind === 'consent' ? Math.max(0, r.daysSinceSent) : null,
      sentAt: r.kind === 'consent' && r.sentAt ? r.sentAt : null,
      late: isLate(due, now),
      created: r.sentAt || now,
      title: { key: TITLE, vars: { name: r.title } },
      sentence,
      href,
      action: null,
    })
  }

  for (const c of facts.carveOuts) {
    const mine = may('provider.carve_out.write')
    out.push({
      area: 'provider',
      kind: 'carve_out',
      key: `carve_out:${c.id}`,
      mine,
      counted: mine,
      halt: false,
      due: null,
      since: null,
      until: null,
      waitingDays: null,
      late: false,
      created: c.proposedAt || now,
      title: { key: `${R}.carveOutTitle`, vars: { instrument: c.instrument } },
      sentence: { key: `${R}.carveOut`, vars: {} },
      href: withQuery(routes.provider.record, { open: 'carve-outs' }),
      action: null,
    })
  }

  return out
}

/** Requests' rows for this seat, in no particular order (`staffWorkFor` orders them). */
export async function providerRequests(session: AppSession): Promise<StaffRow[]> {
  return composeProviderRequests(await fetchProviderFacts(session), mayFor(session), clock().iso())
}
