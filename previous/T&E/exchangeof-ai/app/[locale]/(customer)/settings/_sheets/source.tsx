/* Connections › one billing source — `?section=connections&sheet=source&id=<source id>` (W4-L2,
   26 Sep 2026; w4-settings-front.md §2.4, §4.6; DESIGN-DIRECTION T3).

   A record sheet over the section: the provider and the source's own name as its title, then
   <SourceSheetBody> — the facts in words and the folds (Updates, Refused keys, Details, More ›
   Disconnect…). Every seat that reads Connections reads a source; Disconnect only for a seat that
   holds `register.source.revoke`. Nothing here is the reader's to do but that one act, so the sheet
   says "Nothing for you to do." to everyone else. An id that is not one of this organisation's
   sources answers one sentence (the read is the tenant's own, under its session). */
import { getTranslations } from 'next-intl/server'

import { RouteSheet } from '@/components/app/route-sheet'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { loadRegister } from '@/components/register/frame'
import { SourceSheetBody } from '@/components/settings/source-sheet-body'
import { commonLabels, type SettingsSectionProps } from '@/components/settings/section-kit'
import { count, dateOnly } from '@/lib/fmt/fmt-v0'
import { listIngestRuns, listRefusals, sourceById } from '@/lib/queries/register/sources'
import { settingsHref } from '@/lib/settings/sections'
import { providerLabel } from '@/lib/ui/labels'

/** Runs are read newest first across every source and kept for this one: enough to find ten. */
const RUNS_READ = 60
const RUNS_SHOWN = 10

export async function SourceSheet({ locale, session, tenant, can, id }: SettingsSectionProps & { id: string }) {
  const [s, t, adm, root, labels, page] = await Promise.all([
    getTranslations({ locale, namespace: 'settings' }),
    getTranslations({ locale, namespace: 'register' }),
    getTranslations({ locale, namespace: 'admin' }),
    getTranslations({ locale }),
    commonLabels(locale),
    loadRegister(locale),
  ])
  const source = /^[0-9a-f-]{36}$/.test(id) ? await sourceById(tenant, id) : null
  const closeHref = settingsHref('connections')

  if (!source) {
    return (
      <RouteSheet kind="source" id={id} closeHref={closeHref} title={s('connections.billingData')} description={s('connections.billingData')} descriptionHidden closeLabel={labels.close}>
        <div data-template="record" data-settings-sheet="source">
          <p className="m-0 text-body" data-sheet-nothing="" data-source-gone="">
            {adm('shared.refused.not_found')}
          </p>
        </div>
      </RouteSheet>
    )
  }

  const [runs, refusals] = await Promise.all([listIngestRuns(tenant, RUNS_READ), listRefusals(tenant)])
  /* Disconnect is the one write here: under impersonation its refusal and audit row stand where
     the act would be, in the More fold (A4 §2.4). */
  const impersonated = source.revokedAt
    ? null
    : await impersonationRefusal({
        session,
        can,
        permission: 'register.source.revoke',
        action: 'register.source.revoke',
        resource: settingsHref('connections', { sheet: 'source', id: source.id }),
        labels: labels.refusal,
      })
  const mine = runs.filter((r) => r.providerAccountId === source.id).slice(0, RUNS_SHOWN)
  const refusedKeys = refusals.filter((r) => r.provider === source.provider)
  const title = `${providerLabel(root, source.provider)} · ${source.displayName}`
  const statusWord = source.revokedAt ? t('sources.revoked') : source.ingestStale ? t('sources.stale') : t('sources.healthy')
  const days = source.rotationDueInDays ?? 0

  return (
    <RouteSheet kind="source" id={id} closeHref={closeHref} title={title} description={title} descriptionHidden closeLabel={labels.close}>
      <div data-template="record" data-settings-sheet="source" className="flex flex-col gap-4">
        <p className="m-0 text-body" data-sheet-nothing="">
          {labels.nothing}
        </p>
        <SourceSheetBody
          source={source}
          runs={mine}
          refusals={refusedKeys}
          mayRevoke={can('register.source.revoke')}
          refused={impersonated}
          locale={locale}
          labels={{
            status: t('col.status'),
            statusWord,
            account: t('col.account'),
            lastUpdate: t('col.lastSuccess'),
            rotation: t('col.rotationDue'),
            // A key already past its day reads "today": the rotation is a reminder, not an expiry.
            keyDue: days > 0 ? s('connections.keyDue', { days: count(days) }) : labels.relative.today,
            updates: s('connections.updates'),
            runStatus: t.raw('sources.runStatus') as Record<string, string>,
            rowsNew: t('col.rowsNew'),
            showReport: t('csv.report.heading'),
            report: {
              heading: t('csv.report.heading'),
              pass: t('csv.report.pass'),
              fail: t('csv.report.fail'),
              hard: t('csv.report.hard'),
              soft: t('csv.report.soft'),
              names: t.raw('csv.report.names') as Record<string, string>,
            },
            refusedKeys: s('connections.refusedKeys'),
            refusalReason: t.raw('sources.refusalReason') as Record<string, string>,
            prefix: t('sources.prefix'),
            details: labels.fold.details,
            lastError: t('col.lastError'),
            adapter: t('col.adapter'),
            scopes: t('col.scopes'),
            more: labels.fold.more,
            disconnect: s('connections.disconnect'),
            working: t('common.working'),
            confirm: {
              title: t('sources.revokeConfirm.title'),
              consequence: t('sources.revokeConfirm.consequence'),
              cancel: t('sources.revokeConfirm.cancel'),
              submit: t('sources.revokeConfirm.submit'),
            },
            gcpWarning: source.provider === 'google_vertex' ? t('sources.gcpWarning', { date: source.earliestAvailable ? dateOnly(source.earliestAvailable) : '—' }) : null,
            bedrockCard: source.provider === 'aws_bedrock' ? t('sources.bedrockCard') : null,
            banner: page.banner,
          }}
        />
      </div>
    </RouteSheet>
  )
}
