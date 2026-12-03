/* /admin/tools — Admin › Test tools: WHAT TIME DOES THE TEST WORLD THINK IT IS, AND WHAT DO THE
   MOCKED SERVICES HOLD? (Wave 6, W6-L3, 26 Sep 2026; w6-staff-merges.md §6.13; BUILD-SPEC-W3-7
   V32.) Answers 404 in production, before anything is read.

     Test tools
     Only in test environments. Production has none of this.
     ▾ Clock                                               26 Sep 2026, 09:00 UTC
         [Advance] [Set] [Reset] · what an advance runs, in order
     ▸ Mocked services
     ▸ Sent mail
     ▸ Internal alerts

   TWO PAGES BECAME FOUR FOLDS (V32): /admin/clock and /admin/mocks both control the simulated
   world, not the venue. /admin/mocks was 13,933 px of eight tables; here each is a table inside a
   closed fold (the house <Fold>, native <details>, works with JavaScript off). The clock is open by
   default, `?open=mocks` opens the mocked services. "What fires next" as a schedule moved to Health
   › Job runs; the ORDER an advance runs the jobs in stays here, with the advance.

   The mock-only feature flags (market mode three, CSV-only ingest, the demo clock — records their
   own seed notes say nothing reads) live under Mocked services, by their codes: this is the test
   world's page, and the codes are what a developer types.

   GATED FIRST (SEC-016): production 404, then the area gate and the page rule (`admin.clock` or
   `admin.mocks`), then each fold is drawn only for the seat that holds its verb — `mockPanel`
   itself answers an empty panel to anyone without `admin.mocks`.

   THE REAL DATE (round 3, plan "make it real" Part 4a). The Clock fold is drawn only when the
   demo clock is on (MOCK_CLOCK=1); otherwise the business clock is the real date and there is
   nothing to move (the actions refuse `demo_clock_off` besides). Jobs › "Run every job now"
   (`runAllJobsAction`, step-up, `admin.jobs`) stands in for the crons in either mode: on the
   real date nothing else runs them on a development machine. It is open by default when there
   is no Clock fold to open. Searched the 21st.dev catalog for an action row (Item Action List,
   Basic Item): the page's own Fold + AdminForm already are that row, so nothing was installed.

   THE RUN SAYS WHAT IT DID (Round 3 · Drinking water, transfer walk D2). "Run every job now" is
   <RunAllJobs> (./run-all-jobs.tsx): "30 of 31 jobs ran. One failed: Old records clean-up — …"
   instead of "Something went wrong". Its step-up remedy sends the person back here with
   `?open=jobs&confirmed=jobs`, and while the confirmation is fresh (`stepUpFresh`) the fold
   opens with one line above the button: "Confirmed — press Run every job now again." The
   house step-up pattern stays — the run is still one more press, made knowingly. */
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { AdminForm, SubmitButton } from '@/components/admin/admin-form'
import { AdminFrame } from '@/components/admin/admin-frame'
import { adminCommonLabels, one } from '@/components/admin/admin-labels'
import { AdminTable, type AdminRow } from '@/components/admin/admin-table'
import { adminFormLabels, stepUpHref } from '@/components/admin/form-labels'
import { gloss } from '@/components/admin/glosses'
import { areaGate } from '@/components/auth/customer-gate'
import { Fold } from '@/components/app/fold'
import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { envelopeTone, invoiceTone, kybTone, settlementTone } from '@/components/figure/state-groups'
import { Input } from '@/components/ui/input'
import type { Locale } from '@/i18n/routing'
import { advanceClockAction, resetClockAction, setClockAction } from '@/lib/actions/admin/clock'
import { setFlagAction } from '@/lib/actions/admin/flags'
import { can } from '@/lib/auth/access'
import { stepUpFresh } from '@/lib/auth/step-up'
import type { Permission } from '@/lib/auth/roles'
import { getSession } from '@/lib/auth/session'
import { clock, demoClockOn } from '@/lib/clock'
import { loadClockOverride } from '@/lib/db/client'
import { isProductionEnv } from '@/lib/env/secret'
import { duePreview } from '@/lib/jobs/runner'
import { listFlags } from '@/lib/queries/admin/flags'
import { mockPanel } from '@/lib/queries/admin/mocks'
import { routes, withQuery } from '@/lib/routes'
import { RunAllJobs } from './run-all-jobs'

/** The flags the product reads (Admin › Rules › Features); the rest are the test world's. */
const PRODUCT_FLAGS = new Set(['mfa'])

type Cell = ReactNode

export default async function AdminToolsPage({ params, searchParams }: PageProps<'/[locale]'>) {
  // Test tools are the test world's (V32): production has none of this, as /admin/mocks.
  if (isProductionEnv()) notFound()
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('admin')
  const session = await getSession()
  const refused = await areaGate(session, locale as Locale, routes.admin.tools, { message: t('guard.permissionDenied') })
  if (refused) return refused
  if (!session) return <AdminFrame locale={locale} current={routes.admin.tools} title={t('tools.title')}>{null}</AdminFrame>

  const may = (p: Permission) => can(session, p)
  const query = await searchParams
  const open = one(query.open)
  const labels = await adminCommonLabels()
  const formLabels = await adminFormLabels(locale, withQuery(routes.admin.tools, { open }))

  await loadClockOverride()
  const now = clock().iso()
  const demoClock = demoClockOn()
  const clockFold = demoClock && may('admin.clock')
  const panel = may('admin.mocks') ? await mockPanel(session) : null
  /* Back from "Confirm it's you" for the run (the remedy below names this page with
     `confirmed=jobs`), and the confirmation still fresh: say so above the button. */
  const jobsConfirmed = one(query.confirmed) === 'jobs' && stepUpFresh(session)
  const jobsReturn = withQuery(routes.admin.tools, { open: 'jobs', confirmed: 'jobs' })
  const jobsFormLabels = { ...formLabels, remedies: { ...formLabels.remedies, step_up_required: { label: t('shared.confirmIt'), href: stepUpHref(locale, jobsReturn) } } }
  const jobNames = Object.fromEntries(duePreview().map((k) => [k, gloss(t, 'jobKind', k)]))
  const testFlags = may('admin.flags') ? (await listFlags(session)).filter((f) => !PRODUCT_FLAGS.has(f.key)) : []

  /** One mocked service as a table, or its one sentence when it holds nothing. */
  const table = (where: string, empty: string, headers: string[], rows: Cell[][], title: (row: Cell[]) => string): ReactNode =>
    rows.length === 0 ? (
      <p className="m-0 text-footnote text-muted-foreground">{empty}</p>
    ) : (
      <AdminTable
        where={`admin:tools:${where}`}
        labels={labels.table}
        density="compact"
        columns={headers.map((h, i) => ({ id: `c${i}`, header: h }))}
        rows={rows.map(
          (r, i): AdminRow => ({
            key: `${where}:${i}`,
            cells: Object.fromEntries(r.map((cell, j) => [`c${j}`, cell])),
            mobile: { title: title(r), meta: r[r.length - 1] },
          }),
        )}
      />
    )
  const service = (title: string, body: ReactNode) => (
    <section className="grid grid-cols-1 gap-2">
      <h3 className="m-0 text-body font-semibold">{title}</h3>
      {body}
    </section>
  )

  return (
    <AdminFrame locale={locale} current={routes.admin.tools} title={t('tools.title')}>
      <div className="grid max-w-[960px] grid-cols-1 gap-4" data-template="table" data-admin-tools="">
        <p className="m-0 text-footnote text-muted-foreground">{t('tools.notice')}</p>

        <div className="flex flex-col divide-y border-y [&>details]:py-3">
          {clockFold ? (
            <Fold name="clock" summary={t('tools.clock')} hint={<Stamp iso={now} />} open={open === null || open === 'clock'}>
              <div className="grid grid-cols-1 gap-4" data-tools-clock="">
                {/* ops.clock_override refuses every write unless app.env = dev (ADR-17). */}
                <p className="m-0 max-w-[70ch] text-footnote text-muted-foreground">{t('clock.devOnlyNote')}</p>
                <div className="flex flex-wrap items-end gap-6">
                  <AdminForm action={advanceClockAction} labels={formLabels}>
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
                        {t('clock.amount')}
                        <Input name="amount" defaultValue="1d" pattern="\d+(d|h|m)?" className="w-24" />
                      </label>
                      <SubmitButton label={t('clock.advance')} pendingLabel={t('shared.submitting')} size="sm" />
                    </div>
                  </AdminForm>
                  <AdminForm action={setClockAction} labels={formLabels}>
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
                        {t('clock.at')}
                        <Input name="at" className="w-56" />
                      </label>
                      <SubmitButton label={t('clock.set')} pendingLabel={t('shared.submitting')} size="sm" />
                    </div>
                  </AdminForm>
                  <AdminForm action={resetClockAction} labels={formLabels}>
                    <SubmitButton label={t('clock.reset')} pendingLabel={t('shared.submitting')} size="sm" />
                  </AdminForm>
                </div>
                <div className="grid grid-cols-1 gap-1">
                  <p className="m-0 text-footnote text-muted-foreground">{t('clock.previewLede')}</p>
                  <ol className="m-0 grid list-decimal gap-1 pl-5 text-footnote" data-clock-preview="">
                    {duePreview().map((k) => (
                      <li key={k} title={k} data-code={k}>
                        {gloss(t, 'jobKind', k)}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </Fold>
          ) : null}

          {may('admin.jobs') ? (
            <Fold name="jobs" summary={t('tools.jobs')} open={open === 'jobs' || (open === null && !clockFold)}>
              <div className="grid grid-cols-1 gap-2" data-tools-jobs="">
                <p className="m-0 max-w-[70ch] text-footnote text-muted-foreground">{t('jobs.runAllLede')}</p>
                <RunAllJobs
                  names={jobNames}
                  confirmed={jobsConfirmed}
                  labels={{
                    submit: t('jobs.runAll'),
                    submitting: t('shared.submitting'),
                    all: t.raw('jobs.runAllAll') as string,
                    some: t.raw('jobs.runAllSome') as string,
                    none: t.raw('jobs.runAllNone') as string,
                    failedOne: t('jobs.runAllFailedOne'),
                    failedMany: t.raw('jobs.runAllFailedMany') as string,
                    confirmed: t('jobs.runAllConfirmed'),
                    form: jobsFormLabels,
                  }}
                />
              </div>
            </Fold>
          ) : null}

          {panel ? (
            <Fold name="mocks" summary={t('tools.mocks')} open={open === 'mocks'}>
              <div className="grid grid-cols-1 gap-6" data-tools-mocks="">
                {service(
                  t('mocks.flags'),
                  <div className="grid grid-cols-1 gap-3">
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(panel.flags).map(([k, v]) => (
                        <StateChip key={k} code={k} gloss={v ? t('flags.on') : t('flags.off')} />
                      ))}
                    </div>
                    {testFlags.map((f) => (
                      <div key={f.key} className="flex flex-wrap items-center gap-3 text-footnote" data-flag={f.key} data-enabled={String(f.enabled)}>
                        <code translate="no" className="font-mono text-caption">
                          {f.key}
                        </code>
                        <span>{f.enabled ? t('rules.feature.on') : t('rules.feature.off')}</span>
                        <AdminForm action={setFlagAction} hidden={{ key: f.key, enabled: String(!f.enabled) }} labels={formLabels}>
                          <SubmitButton label={f.enabled ? t('flags.disable') : t('flags.enable')} pendingLabel={t('shared.submitting')} size="sm" />
                        </AdminForm>
                      </div>
                    ))}
                  </div>,
                )}
                {service(
                  t('mocks.secrets'),
                  table(
                    'secrets',
                    t('mocks.emptySecrets'),
                    [t('mocks.secretName'), t('mocks.secretPrefix'), t('mocks.created'), t('mocks.revoked')],
                    panel.secrets.map((s) => [
                      s.name,
                      <code key="p" translate="no">{s.prefix}</code>,
                      s.createdAt ? <Stamp key="c" iso={s.createdAt} /> : '—',
                      s.revokedAt ? <Stamp key="r" iso={s.revokedAt} /> : t('mocks.active'),
                    ]),
                    (r) => String(r[0]),
                  ),
                )}
                {service(
                  t('mocks.kyb'),
                  table(
                    'kyb',
                    t('mocks.emptyKyb'),
                    [t('mocks.kybLegalName'), t('mocks.kybJurisdiction'), t('mocks.kybTierCol'), t('mocks.kybStatus')],
                    panel.kybCases.map((k) => [k.legalName, k.jurisdiction, k.tier, <StateChip key="s" code={k.status} gloss={gloss(t, 'kybStatus', k.status)} tone={kybTone(k.status)} />]),
                    (r) => String(r[0]),
                  ),
                )}
                {service(
                  t('mocks.sanctions'),
                  table(
                    'sanctions',
                    t('mocks.emptySanctions'),
                    [t('mocks.sanctionsList'), t('mocks.sanctionsEntry'), t('mocks.sanctionsCountry'), t('mocks.sanctionsVersion')],
                    panel.sanctionsList.map((s) => [s.list, s.entryName, s.country ?? '—', <Stamp key="v" iso={s.listVersion} mode="dateOnly" />]),
                    (r) => String(r[1]),
                  ),
                )}
                {service(
                  t('mocks.esign'),
                  table(
                    'esign',
                    t('mocks.emptyEsign'),
                    [t('mocks.esignTitle'), t('mocks.esignState'), t('mocks.esignSigned')],
                    panel.esignEnvelopes.map((e) => [e.title, <StateChip key="s" code={e.state} gloss={gloss(t, 'esignState', e.state)} tone={envelopeTone(e.state)} />, e.signedAt ? <Stamp key="d" iso={e.signedAt} /> : '—']),
                    (r) => String(r[0]),
                  ),
                )}
                {service(
                  t('mocks.payments'),
                  table(
                    'payments',
                    t('mocks.emptyPayments'),
                    [t('mocks.paymentAmount'), t('mocks.paymentState'), t('mocks.paymentHold'), t('mocks.paymentDeadline')],
                    panel.payments.map((p) => [
                      <Money key="a" v={p.amount} currency={p.currency === 'TRY' ? 'TRY' : 'USD'} />,
                      <StateChip key="s" code={p.state} gloss={gloss(t, 'paymentState', p.state)} tone={settlementTone(p.state)} />,
                      p.holdUntil ? <Stamp key="h" iso={p.holdUntil} /> : '—',
                      p.deadline ? <Stamp key="dl" iso={p.deadline} /> : '—',
                    ]),
                    () => t('mocks.payments'),
                  ),
                )}
                {service(
                  t('mocks.invoices'),
                  table(
                    'invoices',
                    t('mocks.emptyInvoices'),
                    [t('mocks.invoiceNumber'), t('mocks.invoiceCustomer'), t('mocks.invoiceAmount'), t('mocks.invoiceStatus')],
                    panel.invoices.map((i) => [i.number, i.customer, <Money key="a" v={i.amount} currency={i.currency === 'TRY' ? 'TRY' : 'USD'} />, <StateChip key="s" code={i.status} gloss={gloss(t, 'invoiceStatus', i.status)} tone={invoiceTone(i.status)} />]),
                    (r) => String(r[1]),
                  ),
                )}
              </div>
            </Fold>
          ) : null}

          {/* Sent mail is drawn only when something is in it: an empty outbox is not a region. */}
          {panel && panel.outbox.length > 0 ? (
            <Fold name="outbox" summary={t('tools.outbox')} open={open === 'outbox'}>
              <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0" data-tools-outbox="">
                  {panel.outbox.map((m) => (
                    <li key={m.id} className="grid grid-cols-1 gap-1 border-b pb-3 last:border-b-0" data-outbox-locale={m.locale}>
                      <span className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
                        <StateChip code={m.channel} gloss={gloss(t, 'outboxChannel', m.channel)} />
                        <span>{m.toAddress}</span>
                        <code translate="no">{m.locale}</code>
                        <code translate="no">{m.template ?? '—'}</code>
                        {m.queuedAt ? <Stamp iso={m.queuedAt} /> : null}
                      </span>
                      {/* A reset or an invitation link arrives here with its token masked (`mockPanel()`). */}
                      <p className="m-0 text-footnote font-semibold">{m.subject}</p>
                      <p className="m-0 max-h-40 overflow-y-auto whitespace-pre-wrap text-footnote text-muted-foreground">{m.body}</p>
                    </li>
                  ))}
              </ul>
            </Fold>
          ) : null}

          {panel ? (
            <Fold name="alerts" summary={t('tools.alerts')} open={open === 'alerts'}>
              {table(
                'alerts',
                t('mocks.emptyAlerts'),
                [t('mocks.alertSeverity'), t('mocks.alertTitle'), t('mocks.alertAcknowledged')],
                panel.internalAlerts.map((a) => [<code key="s" translate="no">{`sev${a.severity}`}</code>, a.title, a.acknowledgedAt ? <Stamp key="a" iso={a.acknowledgedAt} /> : t('mocks.alertOpen')]),
                (r) => String(r[1]),
              )}
            </Fold>
          ) : null}
        </div>
      </div>
    </AdminFrame>
  )
}
