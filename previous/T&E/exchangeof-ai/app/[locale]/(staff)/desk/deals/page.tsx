/* /desk/deals — Desk › Deals (Deals · Seller leads · Buyer leads): which deals and leads are we working,
   and what is the next step on each? (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.2;
   BUILD-SPEC-W3-7 V10, V17, V29).

     Deals
     [Deals]  Seller leads  Buyer leads
     ┌ Customer · What we are doing · Stage · Next step · Owner ┐   ten rows a page; a row opens its sheet

   The eight-lane Kanban and the two lead pages are gone: one table per view, no row controls, and a
   deal's or a lead's record is a sheet over this page (`?sheet=deal&id=`, `?view=…&sheet=lead&id=`)
   that steps through the view's rows with Previous and Next (V10). A row links through the route
   builders (`routes.desk.deal`, `routes.desk.lead`); W6-R flips `deal` to this page's sheet when it
   retires /desk/deals/[id] (A6 §7.2). No filled button on the page: a deal starts from a seller
   lead's sheet. The page reads its URL, gates on the whole href, and only then reads rows.

   Round 3 · Stage 6 (lane B, plan Part 5a): a fourth view, ENQUIRIES — the /contact messages
   (core.lead): Received · Name · Company · Wants · Status, a row opening `?sheet=enquiry&id=` with
   "Invite to apply" and "Mark handled". */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { PageTabs } from '@/components/app/page-header'
import { areaGate } from '@/components/auth/customer-gate'
import { DeskFrame } from '@/components/desk/desk-frame'
import { askedOf, one, viewHref, viewsOf } from '@/components/desk/views'
import type { Locale } from '@/i18n/routing'
import { seatCan } from '@/lib/auth/access'
import { getSession } from '@/lib/auth/session'
import { routes, withQuery } from '@/lib/routes'
import { DealSheet } from '../_sheets/deal'
import { EnquirySheet } from '../_sheets/enquiry'
import { LeadSheet } from '../_sheets/lead'
import { DealsTable, LeadsTable, dealRows, leadRows } from '../_views/deals'
import { EnquiriesTable, enquiryRows } from '../_views/enquiries'

export default async function DeskDealsPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('desk')
  const session = await getSession()
  const sp = await searchParams
  const asked = askedOf('desk.deals', sp, ['deal', 'lead', 'enquiry'])
  const refused = await areaGate(session, locale as Locale, asked.gateHref, { message: t('guard.permissionDenied') })
  if (refused) return refused
  if (!session) return <DeskFrame locale={locale} current={routes.desk.deals} title={t('deals.title')}>{null}</DeskFrame>

  const rt = await getTranslations()
  const may = await seatCan()
  const { view, readable } = viewsOf(asked, may)
  const here = viewHref(asked, view)
  const side = view === 'buyers' ? 'buyers' : 'sellers'

  const deals = view === 'deals' || asked.sheet === 'deal' ? await dealRows(session) : []
  const enquiries = view === 'enquiries' || asked.sheet === 'enquiry' ? await enquiryRows(session) : []
  const leads = view === 'sellers' || view === 'buyers' ? await leadRows(session, side) : []

  /* The sheet steps through the view it belongs to, in the table's order (V10). */
  const sheetId = asked.sheet !== null ? asked.id : null
  const stepper = (() => {
    if (sheetId === null) return null
    if (asked.sheet === 'deal') {
      const at = deals.findIndex((d) => d.id === sheetId)
      if (at === -1) return null
      const href = (i: number) => (deals[i] ? routes.desk.deal(deals[i].id) : null)
      return { prev: href(at - 1), next: href(at + 1) }
    }
    if (asked.sheet === 'enquiry') {
      const at = enquiries.findIndex((e) => e.id === sheetId)
      if (at === -1) return null
      const href = (i: number) => (enquiries[i] ? routes.desk.enquiry(enquiries[i].id) : null)
      return { prev: href(at - 1), next: href(at + 1) }
    }
    const at = leads.findIndex((l) => l.id === sheetId)
    if (at === -1) return null
    const href = (i: number) => (leads[i] ? routes.desk.lead(side, leads[i].id) : null)
    return { prev: href(at - 1), next: href(at + 1) }
  })()

  const sheetProps = {
    session,
    locale: locale as Locale,
    id: sheetId,
    closeHref: here,
    selfHref: withQuery(here, { sheet: asked.sheet, id: sheetId }),
    done: one(sp.done) === '1',
    stepper,
  }

  const strip =
    readable.length > 1 ? (
      <div className="mb-4">
        <PageTabs
          label={t('deals.title')}
          scroll={false}
          items={readable.map((v) => ({ label: rt(asked.spec.labelKey(v) as never), href: viewHref(asked, v), current: v === view }))}
        />
      </div>
    ) : null

  return (
    <DeskFrame locale={locale} current={routes.desk.deals} title={t('deals.title')}>
      <div data-template="table" data-desk-view={view}>
        {strip}
        {view === 'deals' ? (
          <DealsTable session={session} rows={deals} here={here} page={asked.page} selectedId={asked.sheet === 'deal' ? sheetId : null} />
        ) : view === 'enquiries' ? (
          <EnquiriesTable rows={enquiries} here={here} page={asked.page} selectedId={asked.sheet === 'enquiry' ? sheetId : null} />
        ) : (
          <LeadsTable rows={leads} side={side} here={here} page={asked.page} selectedId={asked.sheet === 'lead' ? sheetId : null} />
        )}
      </div>
      {asked.sheet === 'deal' ? <DealSheet p={sheetProps} /> : null}
      {asked.sheet === 'lead' ? <LeadSheet p={sheetProps} /> : null}
      {asked.sheet === 'enquiry' ? <EnquirySheet p={sheetProps} /> : null}
    </DeskFrame>
  )
}
