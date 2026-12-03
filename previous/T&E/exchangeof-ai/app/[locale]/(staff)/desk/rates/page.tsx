/* /desk/rates — Desk › Rates (List rates · Model prices · FX rates): which rates are in force today?
   (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.4; BUILD-SPEC-W3-7 V29).

     Rates                                           Show history ( )   [ Add a rate ]
     [List rates]  Model prices  FX rates
     ┌ Instrument · Region · Rate · In force from · Source ┐

   Three reference cards (/desk/reference/{instrument-rates,price-points,fx}) are its views. Each
   view shows the rate in force per key; "Show history" (`?history=1`) shows every row. "Add a rate"
   — the desk lead's (`desk.reference.write`) and the page's one filled button — opens the current
   view's form in a sheet (`?sheet=add`, its own read rule). The page reads its URL, gates on the
   whole href, and only then reads the view. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { HistorySwitch } from '@/components/app/history-switch'
import { PageTabs } from '@/components/app/page-header'
import { areaGate } from '@/components/auth/customer-gate'
import { DeskFrame } from '@/components/desk/desk-frame'
import { askedOf, one, viewHref, viewsOf } from '@/components/desk/views'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { seatCan } from '@/lib/auth/access'
import { getSession } from '@/lib/auth/session'
import { routes, withQuery } from '@/lib/routes'
import { AddRateSheet } from '../_sheets/add-rate'
import { RatesTable, type RatesView } from '../_views/rates'

export default async function DeskRatesPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('desk')
  const session = await getSession()
  const sp = await searchParams
  const asked = askedOf('desk.rates', sp, ['add'])
  const refused = await areaGate(session, locale as Locale, asked.gateHref, { message: t('guard.permissionDenied') })
  if (refused) return refused
  if (!session) return <DeskFrame locale={locale} current={routes.desk.rates} title={t('rates.title')}>{null}</DeskFrame>

  const rt = await getTranslations()
  const may = await seatCan()
  const { view, readable } = viewsOf(asked, may)
  const history = one(sp.history) === '1'
  const here = viewHref(asked, view, { history: history ? '1' : null })

  const actions = (
    <>
      <HistorySwitch href={here} on={history} label={t('rates.history')} />
      {may('desk.reference.write') ? (
        <Button asChild>
          <Link href={withQuery(here, { sheet: 'add' })} scroll={false} className="plain" data-desk-action="add-rate">
            {t('rates.add')}
          </Link>
        </Button>
      ) : null}
    </>
  )

  const strip =
    readable.length > 1 ? (
      <div className="mb-4">
        <PageTabs
          label={t('rates.title')}
          scroll={false}
          items={readable.map((v) => ({ label: rt(asked.spec.labelKey(v) as never), href: viewHref(asked, v, { history: history ? '1' : null }), current: v === view }))}
        />
      </div>
    ) : null

  return (
    <DeskFrame locale={locale} current={routes.desk.rates} title={t('rates.title')} aside={actions}>
      <div data-template="table" data-desk-view={view}>
        {strip}
        <RatesTable session={session} view={view as RatesView} history={history} here={here} page={asked.page} />
      </div>
      {asked.sheet === 'add' ? (
        <AddRateSheet
          view={view as RatesView}
          p={{ session, locale: locale as Locale, id: null, closeHref: here, selfHref: withQuery(here, { sheet: 'add' }), done: false, stepper: null }}
        />
      ) : null}
    </DeskFrame>
  )
}
