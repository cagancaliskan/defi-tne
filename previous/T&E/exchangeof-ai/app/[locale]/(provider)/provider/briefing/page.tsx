/* /provider/briefing — the anonymised stranding curve for this provider's instrument, by
   expiry month (19 §4 rung 1; 05 §6). Renders only when the whole curve clears
   k-anonymity (≥5 customer tenants, none above 30% of the USD total) and publishes a month
   only when that month clears it on its own; withheld months are counted, never named.
   Every forecast is one currency before it is summed: non-USD figures are converted
   through the dated fx_rate (P5-G#2), and the rate date is stamped. No party names, no
   per-tenant figures. The PDF (`./pdf`, the shared document renderer) prints the same
   aggregate and exists only once the rule has cleared. States: E0 (no authority / the rule has not cleared) · SUPPRESSED
   (withheld months, forecasts without a dated rate).

   THE QUIET PASS (Wave 1, 24 Sep 2026): no intro; the instrument is its name; a withheld
   curve says WHICH part of the rule it failed in words, the code riding in `data-reason`; the
   PDF link is the stock outline button, not a mono uppercase box. The month tiles stay (the
   briefing IS those months).

   THE h1 IS THE MENU WORD (Round 4 · Part 1, P40, 11 Oct 2026): the page is named "Briefing" as
   the lit menu entry is; "Unused-capacity briefing" is the PDF's own title
   (lib/queries/provider/briefing-document.ts), a document that stands alone.

   SECURITY-R1 SEC-022 (25 Sep 2026). The line used to print the largest tenant's share, and
   share × a month's total named that customer's likely-unused value. It says instead that no
   organisation is above the share cap — true of every curve that renders, by the rule — and
   the month values arrive rounded to ten thousand US dollars (lib/queries/provider/
   briefing.ts), which the note under the line says. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { ProviderFrame, requireProviderAccess } from '@/components/provider/provider-frame'
import { EmptyState } from '@/components/app/empty-state'
import { StatStrip, StatTile } from '@/components/app/stat-tile'
import { Button } from '@/components/ui/button'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import type { AppObservation } from '@/lib/fmt/figure'
import { count as fmtCount } from '@/lib/fmt/fmt-v0'
import { briefing } from '@/lib/queries/provider/briefing'
import { routes } from '@/lib/routes'

const COUNT = { unit: 'count', decimals: 0 } as const

export default async function ProviderBriefingPage({ params }: PageProps<'/[locale]/provider/briefing'>) {
  const { locale } = await params
  // Locale-prefixed: <Figure>'s `methodHref` used to default to a bare '/method', which
  // threw a Turkish reader into the English methodology page (CLAUDE.md rule 11).
  const methodHref = `/${locale}${routes.method}`
  setRequestLocale(locale)
  const t = await getTranslations('provider')
  const m = await getTranslations('market-common')
  const access = await requireProviderAccess(routes.provider.briefing)
  const b = access.status === 'ok' ? await briefing(access.session) : null

  const count = (n: number, observedAt: string): AppObservation => ({
    value: String(n), unit: 'count', decimals: 0, observedAt, quality: 'measured', sourceKind: 'derived', method: '#strand-v0.1',
  })

  return (
    <ProviderFrame access={access} locale={locale} current={routes.provider.briefing} title={t('nav.briefing')}>
      {!b ? (
        <EmptyState sentence={t('carveOuts.noAuthority')} />
      ) : !b.ok ? (
        <div className="grid grid-cols-1 gap-3" data-briefing="refused" data-template="card">
          {/* The suppression sentence is about the MARKET being too thin; these two reasons
              are about our own lookup and must not borrow it (lib/queries/provider/briefing.ts). */}
          <EmptyState
            sentence={
              b.reasons.some((r) => r === 'provider_kind_unresolved' || r === 'instrument_unresolved')
                ? t('briefing.unresolved')
                : t('briefing.notEnough')
            }
          />
          {/* Which half of the anonymity rule failed, in words — only under the sentence that
              names both halves; the lookup reasons already have a sentence of their own. */}
          {b.reasons.some((r) => r === 'fewer_than_min_contributors' || r === 'contributor_share_exceeded') && (
            <ul className="m-0 list-none p-0 text-footnote text-muted-foreground">
              {b.reasons
                .filter((r) => r === 'fewer_than_min_contributors' || r === 'contributor_share_exceeded')
                .map((reason) => (
                  <li key={reason} data-reason={reason}>
                    {t(`briefing.reason.${reason}` as never)}
                  </li>
                ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6" data-briefing="curve" data-template="card">
          <p className="m-0 text-footnote text-muted-foreground">
            <span data-instrument={b.instrument}>{m.has(`instrument.${b.instrument}` as never) ? m(`instrument.${b.instrument}` as never) : b.instrument}</span> · {t('briefing.contributors')}: <FigureCell where="provider:briefing:tenants" column={COUNT} o={count(b.tenantCount, b.asOf)} />
          </p>
          <p className="m-0 text-caption text-muted-foreground">
            <span data-briefing="share-cap">{t('briefing.shareCap')}</span> {t('briefing.rounded')} {t('briefing.kAnonNote')}
          </p>
          {b.fxRateDate && (
            <p className="m-0 text-caption text-muted-foreground">
              {t('briefing.fxConverted')} <Stamp iso={b.fxRateDate} mode="dateOnly" />
            </p>
          )}
          {b.byMonth.length === 0 ? (
            <EmptyState sentence={t('briefing.allWithheld')} />
          ) : (
            <StatStrip cols={4}>
              {b.byMonth.map((m) => {
                const o: AppObservation = {
                  value: m.strandedP50Usd,
                  unit: 'USD',
                  decimals: 0,
                  observedAt: b.asOf,
                  quality: 'estimated',
                  sourceKind: 'estimate',
                  method: '#strand-v0.1',
                  methodologyVersion: 'strand-v0.1',
                  n: m.tenantCount,
                  nLabel: t.raw('briefing.nTenants') as string,
                }
                return (
                  <div key={m.month} data-briefing-month={m.month}>
                    <StatTile
                      label={
                        <>
                          {t('briefing.expiryMonth')} · <Stamp iso={`${m.month}-01`} mode="dateOnly" />
                        </>
                      }
                    >
                      <Figure o={o} where="provider:briefing:stranded" methodHref={methodHref} />
                    </StatTile>
                  </div>
                )
              })}
            </StatStrip>
          )}
          {b.withheldMonths > 0 && (
            <Figure
              where="provider:briefing:withheld"
              o={{ ...count(b.withheldMonths, b.asOf), suppressed: { reason: t('briefing.withheldMonths', { count: fmtCount(b.withheldMonths) }) } }}
            methodHref={methodHref} />
          )}
          {b.excludedNoFx > 0 && (
            <Figure
              where="provider:briefing:no-fx"
              o={{ ...count(b.excludedNoFx, b.asOf), suppressed: { reason: t('briefing.excludedNoFx', { count: fmtCount(b.excludedNoFx) }) } }}
            methodHref={methodHref} />
          )}
          <p className="m-0">
            {/* A file download, not a page: a plain anchor inside the stock outline button. */}
            <Button asChild variant="outline" size="sm">
              <a href={`/${locale}${routes.provider.briefing}/pdf`} download data-briefing="pdf">
                {t('briefing.pdfDownload')}
              </a>
            </Button>
          </p>
        </div>
      )}
    </ProviderFrame>
  )
}
