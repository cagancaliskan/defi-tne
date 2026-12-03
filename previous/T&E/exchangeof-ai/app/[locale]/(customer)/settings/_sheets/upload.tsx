/* Connections › "Upload a billing export" — `?section=connections&sheet=upload[&run=<id>]` (W4-L2,
   26 Sep 2026; w4-settings-front.md §2.4, §4.6; DESIGN-DIRECTION T4).

   Replaces /register/sources/csv. One step: <CsvForm> (choose the export the file came from, the
   file, the stated invoice total; validate through the upload handler, then load — two forms since
   debt #56, see components/register/csv-form.tsx), then the last load read BACK
   from the database — by `?run=` when the link names one, else the newest CSV run — as fact rows
   and its ten-check report, so a reload, a bookmark or a link from anywhere keeps the answer to
   "did it reconcile?". A named run that is gone says so; it is never answered with another run.
   The exact headers each export must carry stay one step away, in a fold (the file must match
   their spelling, so they are shown exactly).

   Opens for `register.source.connect`; under impersonation the refusal and its audit row stand
   where the form would be. */
import { getTranslations } from 'next-intl/server'

import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { Figure, Rate } from '@/components/figure'
import { CsvForm } from '@/components/register/csv-form'
import { loadRegister } from '@/components/register/frame'
import { METHOD, moneyObs, pctObs } from '@/components/register/obs'
import { ValidationReport } from '@/components/register/validation-report'
import { commonLabels, type SettingsSectionProps } from '@/components/settings/section-kit'
import { CSV_ADAPTER_HEADERS, CSV_ADAPTER_IDS } from '@/lib/actions/register/csv-adapters'
import { ingestRunById, listIngestRuns } from '@/lib/queries/register/sources'
import { settingsHref } from '@/lib/settings/sections'

const RUNS = 25

export async function UploadSheet({ locale, session, tenant, can, query }: SettingsSectionProps) {
  const [s, t, labels] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'register' }), commonLabels(locale)])
  const refused = await impersonationRefusal({
    session,
    can,
    permission: 'register.source.connect',
    action: 'register.csv.load',
    resource: settingsHref('connections', { sheet: 'upload' }),
    labels: labels.refusal,
  })
  if (!can('register.source.connect') && !refused) return null

  const page = await loadRegister(locale)
  const wanted = typeof query.run === 'string' && /^[0-9a-f-]{36}$/.test(query.run) ? query.run : null
  const run = wanted
    ? await ingestRunById(tenant, wanted)
    : ((await listIngestRuns(tenant, RUNS)).find((r) => (CSV_ADAPTER_IDS as readonly string[]).includes(r.adapter)) ?? null)
  const at = run ? (run.finishedAt ?? run.startedAt) : null
  const adapterName = (id: string) => (t.has(`csv.adapterName.${id}`) ? t(`csv.adapterName.${id}`) : id)
  const reportLabels = {
    heading: t('csv.report.heading'),
    pass: t('csv.report.pass'),
    fail: t('csv.report.fail'),
    hard: t('csv.report.hard'),
    soft: t('csv.report.soft'),
    names: t.raw('csv.report.names') as Record<string, string>,
  }

  return (
    <RouteSheet
      kind="upload"
      id=""
      closeHref={settingsHref('connections')}
      title={s('connections.uploadTitle')}
      description={s('connections.uploadTitle')}
      descriptionHidden
      closeLabel={labels.close}
    >
      <div data-template="flow" data-settings-sheet="upload" className="flex flex-col gap-5">
        {refused ?? (
          <>
            <p className="m-0 text-footnote text-muted-foreground">{t('csv.uploadNote')}</p>
            <CsvForm
              adapters={CSV_ADAPTER_IDS.map((id) => ({ id, label: adapterName(id) }))}
              locale={locale}
              labels={{
                adapter: t('csv.adapter'),
                adapterHint: t('csv.adapterHint'),
                file: t('csv.file'),
                statedTotal: t('csv.statedTotal'),
                statedTotalHint: t('csv.statedTotalHint'),
                statedCurrency: t('csv.statedCurrency'),
                validate: t('csv.validate'),
                validating: t('csv.validating'),
                load: t('csv.load'),
                loading: t('csv.loading'),
                sha256: t('csv.sha256'),
                rows: t('csv.rows'),
                rowsNew: t('csv.rowsNew'),
                costDelta: t('csv.costDelta'),
                status: t('csv.status'),
                statusNames: t.raw('sources.runStatus') as Record<string, string>,
                warnings: t('csv.warnings'),
                again: t('csv.again'),
                report: reportLabels,
                banner: page.banner,
              }}
            />
          </>
        )}

        {/* A NAMED RUN THAT IS GONE IS NOT "YOU HAVE NEVER LOADED A CSV" (the old page's rule):
            never answered with the newest run instead. */}
        {wanted && !run ? (
          <p className="m-0 text-footnote text-muted-foreground" data-run-gone="">
            {t('csv.runGone')}
          </p>
        ) : run && at ? (
          <section data-csv-last-run="" className="flex flex-col gap-3">
            <h3>{t('csv.lastRun')}</h3>
            <KeyValueList
              items={[
                { label: t('csv.adapter'), value: <span title={run.adapter} data-code={run.adapter}>{adapterName(run.adapter)}</span> },
                { label: t('csv.kpiNewRows'), value: <Rate v={String(run.rowsNew)} unit="count" decimals={0} /> },
                ...(run.costDelta !== null
                  ? [
                      {
                        label: t('csv.kpiCostDelta'),
                        value: <Figure o={moneyObs(run.costDelta, run.currency, { observedAt: at, quality: 'measured', method: METHOD.ingest })} where="settings:upload:cost-delta" labels={page.figureLabels} methodHref={page.methodHref} />,
                      },
                    ]
                  : []),
                ...(run.reconDeltaPct !== null
                  ? [
                      {
                        label: t('csv.kpiRecon'),
                        value: (
                          <Figure
                            o={pctObs(run.reconDeltaPct, { observedAt: at, alreadyPct: true, decimals: 2, quality: 'measured', method: METHOD.ingest })}
                            where="settings:upload:recon"
                            labels={page.figureLabels}
                            methodHref={page.methodHref}
                          />
                        ),
                      },
                    ]
                  : []),
                { label: t('csv.kpiState'), value: <span data-code={run.status}>{t(`sources.runStatus.${run.status}`)}</span> },
              ]}
            />
            {run.validationReport.length > 0 ? (
              <Fold name="checks" summary={t('csv.report.heading')}>
                <ValidationReport checks={run.validationReport} labels={reportLabels} />
              </Fold>
            ) : null}
          </section>
        ) : null}

        <Fold name="headers" summary={t('csv.headers')}>
          <ul className="m-0 list-none p-0">
            {CSV_ADAPTER_IDS.map((id) => (
              <li key={id} className="border-b border-border py-2 last:border-b-0">
                <p className="m-0 text-footnote" title={id} data-code={id}>
                  {adapterName(id)}
                </p>
                <code className="mt-1 block break-all text-caption text-muted-foreground" translate="no">
                  {CSV_ADAPTER_HEADERS[id].join(',')}
                </code>
              </li>
            ))}
          </ul>
        </Fold>
      </div>
    </RouteSheet>
  )
}
