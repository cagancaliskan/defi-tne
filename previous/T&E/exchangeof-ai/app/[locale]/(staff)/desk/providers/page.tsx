/* /desk/providers — Desk › Providers (Providers · People who can consent): who at each provider can
   consent, and what does each provider allow? (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.3;
   BUILD-SPEC-W3-7 §8.3, V8, V16, V29).

     Providers                                                        [ Add a person ]  (people view)
     [Providers]  People who can consent
     ┌ Provider · How it takes part · Price · People ┐

   Two old pages are its views: the provider list (the desk's) and /desk/authorities (the desk's and
   the second-person confirmers': desk_lead, compliance — V29 widens the page rule with the menu item
   at W6-R; until then compliance keeps /desk/authorities). A provider's record is a sheet
   (`?sheet=provider&id=`, desk only), and so is "Add a person" (`?view=people&sheet=new-person`, the
   register's writers). The page reads its URL, gates on the whole href — each view and sheet has its
   own rule (`QUERY_READ`) — and only then reads rows. The providers bar chart and the seven
   always-open panels of the provider page are gone; no dot and no icon beside a name (V8). */
import { getTranslations, setRequestLocale } from 'next-intl/server'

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
import { NewPersonSheet } from '../_sheets/new-person'
import { PROVIDER_LOGS, ProviderSheet, type ProviderLog } from '../_sheets/provider'
import { PeopleTable, ProvidersTable, providerRows } from '../_views/providers'

export default async function DeskProvidersPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('desk')
  const session = await getSession()
  const sp = await searchParams
  const asked = askedOf('desk.providers', sp, ['provider', 'new-person'])
  const refused = await areaGate(session, locale as Locale, asked.gateHref, { message: t('guard.permissionDenied') })
  if (refused) return refused
  if (!session) return <DeskFrame locale={locale} current={routes.desk.providers} title={t('providers.title')}>{null}</DeskFrame>

  const rt = await getTranslations()
  const may = await seatCan()
  const { view, readable } = viewsOf(asked, may)
  const here = viewHref(asked, view)
  const title = readable.length === 1 ? rt(asked.spec.labelKey(view) as never) : t('providers.title')

  /* The provider list is read for its view, and for the provider sheet's Previous / Next. */
  const rows = view === 'providers' || asked.sheet === 'provider' ? await providerRows(session) : []
  const at = asked.sheet === 'provider' && asked.id !== null ? rows.findIndex((r) => r.provider === asked.id) : -1
  const stepHref = (i: number) => (rows[i] ? routes.desk.provider(rows[i].provider) : null)

  const actions =
    view === 'people' && may('desk.authority.write') ? (
      <Button asChild>
        <Link href={withQuery(here, { sheet: 'new-person' })} scroll={false} className="plain" data-desk-action="new-person">
          {t('providers.people.add')}
        </Link>
      </Button>
    ) : null

  const strip =
    readable.length > 1 ? (
      <div className="mb-4">
        <PageTabs
          label={t('providers.title')}
          scroll={false}
          items={readable.map((v) => ({ label: rt(asked.spec.labelKey(v) as never), href: viewHref(asked, v), current: v === view }))}
        />
      </div>
    ) : null

  const sheetBase = { session, locale: locale as Locale, closeHref: here, done: one(sp.done) === '1' }
  const log = one(sp.log)
  let sheet = null
  if (asked.sheet === 'provider') {
    sheet = (
      <ProviderSheet
        p={{
          ...sheetBase,
          id: asked.id,
          selfHref: withQuery(here, { sheet: 'provider', id: asked.id }),
          stepper: at === -1 ? null : { prev: stepHref(at - 1), next: stepHref(at + 1) },
        }}
        log={log !== null && (PROVIDER_LOGS as readonly string[]).includes(log) ? (log as ProviderLog) : null}
      />
    )
  } else if (asked.sheet === 'new-person') {
    sheet = <NewPersonSheet p={{ ...sheetBase, id: null, selfHref: withQuery(here, { sheet: 'new-person' }), stepper: null }} provider={one(sp.provider)} />
  }

  return (
    <DeskFrame locale={locale} current={routes.desk.providers} title={title} aside={actions}>
      <div data-template="table" data-desk-view={view}>
        {strip}
        {view === 'providers' ? <ProvidersTable rows={rows} here={here} page={asked.page} /> : null}
        {view === 'people' ? <PeopleTable session={session} locale={locale} may={may} here={here} page={asked.page} /> : null}
      </div>
      {sheet}
    </DeskFrame>
  )
}
