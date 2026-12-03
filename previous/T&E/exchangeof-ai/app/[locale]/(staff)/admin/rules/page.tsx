/* /admin/rules — Admin › Rules: WHICH INSTRUMENT RULES AND FEATURES ARE IN FORCE, AND WHO MAY DO
   WHAT? (Wave 6, W6-L3, 26 Sep 2026; w6-staff-merges.md §6.11.)

     Rules
     [██Instrument rules██]  Features  Who can do what
     Signed carve-outs to put into effect
     │ Google Vertex · all instruments · signed carve-out            [Put into effect…] │
     │ Instrument        Region         How it trades                  In force since   │
     │ Azure PTU         West Europe    the desk negotiates each …     1 Aug 2026       │

   THREE PAGES BECAME THREE VIEWS. /admin/instruments (the rule editor), /admin/flags (the
   switches) and the ops_admin half of /desk/instruments (putting a provider's signed standing
   carve-out into effect, LP-2) — and a view that did not exist: the staff half of the roles page
   (plan §4.5), read-only, because the matrix is `PERMS` in code. Each view carries its old page's
   verb (`QUERY_READ`): instrument rules `admin.instruments`, features `admin.flags`, who can do
   what `admin.audit.read`.

   INSTRUMENT RULES. The rules in force, one row each, in words; the row opens the rule's sheet
   (_sheets/rule.tsx), where "Change how it is priced…" lives — a row carries no form (A5 W5-3).
   A signed carve-out waiting to be put into effect is a row ABOVE the table with its one outline
   "Put into effect…", which asks first (the desk's `applyCarveOutAction`, unchanged, for the
   seat that holds `desk.instrument_rule.write`).

   FEATURES. The switches the venue reads. Of the four flags on file only two-step sign-in is read
   by the product; the other three are mock-only records (their seed notes say so) and live in
   Test tools. A developer note is not a reader's word and is not drawn.

   WHO CAN DO WHAT. Staff, index and regulator roles as rows; five verb families as columns, each
   cell the number of that family's verbs the role holds (a role that holds none draws nothing);
   the codes themselves in one fold, "Permission codes, for auditors".

   ADD INSTRUMENT RULE (Round 3 · Stage 6, plan Part 4d). On the Instrument rules view, a seat that
   holds `admin.instruments` has one header button, "Add instrument rule", which opens
   `?sheet=new-rule` (_sheets/rule.tsx `AdminNewRuleSheet`). The door is OUTLINE (Round 4 · Part 1,
   P32, 11 Oct 2026): the page has no filled act; the one filled submit is in the sheet it opens (S61). */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { AdminForm, SubmitButton } from '@/components/admin/admin-form'
import { AdminFrame } from '@/components/admin/admin-frame'
import { adminCommonLabels, one } from '@/components/admin/admin-labels'
import { AdminTable, type AdminRow } from '@/components/admin/admin-table'
import { adminFormLabels } from '@/components/admin/form-labels'
import { gloss, roleName } from '@/components/admin/glosses'
import { gateHref, pickView, ViewStrip } from '@/components/admin/views'
import { areaGate } from '@/components/auth/customer-gate'
import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { ApplyCarveOutForm } from '@/components/desk/admin-forms'
import { deskFormLabels } from '@/components/desk/table-labels'
import type { Locale } from '@/i18n/routing'
import { setFlagAction } from '@/lib/actions/admin/flags'
import { can } from '@/lib/auth/access'
import { PERMS, ROLES_BY_ORG_TYPE, type Permission, type Role } from '@/lib/auth/roles'
import { getSession } from '@/lib/auth/session'
import { listFlags, type FlagRow } from '@/lib/queries/admin/flags'
import { listInstrumentRules, type InstrumentRuleRow } from '@/lib/queries/admin/instruments'
import { pendingCarveOuts } from '@/lib/queries/desk/reference'
import { routes, withQuery } from '@/lib/routes'
import { providerLabel, regionLabel } from '@/lib/ui/labels'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { AdminNewRuleSheet, AdminRuleSheet, instrumentWord } from '../_sheets/rule'

/** The flags the product reads, and the word each is known by (`admin.*`). The rest are mock-only
 *  records, shown in Test tools. */
const FEATURES: Record<string, string> = { mfa: 'orgs.memberTwoStep' }

/** The five verb families of the matrix, and the area word each column is headed by
 *  (`nav.areas.*`; halts by `common.staff.halt.title`). */
const FAMILIES = ['desk', 'compliance', 'admin', 'index', 'halt'] as const

/** The operating side's roles, in the order their organisations are listed. */
const OPERATING_ROLES: readonly Role[] = [...ROLES_BY_ORG_TYPE.te_staff, ...ROLES_BY_ORG_TYPE.benchmark_admin, ...ROLES_BY_ORG_TYPE.regulator_readonly]

export default async function AdminRulesPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('admin')
  const rt = await getTranslations()
  const session = await getSession()
  const sp = await searchParams
  const may = (p: Permission) => session !== null && can(session, p)

  const sheetId = one(sp.sheet) === 'rule' ? one(sp.id) : null
  const { view, explicit } = pickView('admin.rules', one(sp.view), may)
  // "Add instrument rule" — on the Instrument rules view, for the seat that may add one.
  const newRule = !sheetId && view === 'instruments' && one(sp.sheet) === 'new-rule' && may('admin.instruments')
  const refused = await areaGate(session, locale as Locale, gateHref(routes.admin.rules, { view: explicit, sheet: sheetId ? 'rule' : newRule ? 'new-rule' : null }), { message: t('guard.permissionDenied') })
  if (refused) return refused
  if (!session) return <AdminFrame locale={locale} current={routes.admin.rules} title={t('rules.title')}>{null}</AdminFrame>

  const labels = await adminCommonLabels()
  const views = <ViewStrip tabKey="admin.rules" current={view} holds={may} label={t('rules.title')} as="select" />
  const here = withQuery(routes.admin.rules, { view: explicit })

  let body: ReactNode = null
  let rules: InstrumentRuleRow[] = []
  if (view === 'instruments' || sheetId) rules = may('admin.instruments') ? await listInstrumentRules(session) : []

  if (view === 'instruments') {
    const current = rules.filter((r) => r.current)
    const mayApply = may('desk.instrument_rule.write')
    const pending = mayApply ? await pendingCarveOuts(session) : []
    const applyLabels = mayApply
      ? await (async () => {
          const d = await getTranslations('desk')
          return { ...(await deskFormLabels()), apply: t('rules.putIntoEffect'), confirmTitle: d('confirm.applyCarveOutTitle'), confirmConsequence: d('confirm.applyCarveOutConsequence') }
        })()
      : null
    const rows: AdminRow[] = current.map((r) => {
      const href = routes.admin.rule(r.id)
      const name = instrumentWord(rt, r.instrument)
      const region = <span title={r.region} data-code={r.region}>{regionLabel(rt, r.region)}</span>
      const how = <span title={`${r.marketForm} · ${r.priceMode}`} data-code={r.priceMode}>{gloss(t, 'priceMode', r.priceMode)}</span>
      return {
        key: r.id,
        href,
        cells: {
          instrument: (
            <span title={`${providerLabel(rt, r.provider)} · ${r.instrument}`} data-code={r.instrument}>
              <InlineLink href={href} arrow={false} data-row-link="">
                {name}
              </InlineLink>
            </span>
          ),
          region,
          how,
          since: r.effectiveFrom ? <Stamp iso={r.effectiveFrom} mode="date" /> : '—',
        },
        mobile: { title: `${name} · ${regionLabel(rt, r.region)}`, meta: how },
      }
    })
    body = (
      <div className="grid grid-cols-1 gap-6" data-template="table" data-admin-rules="instruments">
        {pending.length > 0 && applyLabels ? (
          <section className="grid grid-cols-1 gap-2" data-carve-outs-pending={pending.length}>
            <h2 className="m-0 text-callout font-semibold">{t('rules.carveOuts')}</h2>
            <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0">
              {pending.map((cp) => (
                <li key={cp.id} className="flex flex-wrap items-center justify-between gap-3 text-body" data-carve-out={cp.id}>
                  <span>
                    <span title={cp.provider}>{providerLabel(rt, cp.provider)}</span> ·{' '}
                    {cp.instrument ? <span title={cp.instrument} data-code={cp.instrument}>{instrumentWord(rt, cp.instrument)}</span> : rt('provider.carveOuts.instrumentAny')}
                  </span>
                  <ApplyCarveOutForm provider={cp.provider} proposalId={cp.id} labels={applyLabels} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {current.length === 0 ? (
          <EmptyState sentence={t('instruments.empty')} />
        ) : (
          <AdminTable
            where="admin:rules:instruments"
            regionLabel={t('rules.views.instruments')}
            labels={labels.table}
            selectedKey={sheetId ?? undefined}
            columns={[
              { id: 'instrument', header: rt('register.form.field.instrument'), width: '28%', clip: true },
              { id: 'region', header: rt('register.form.field.region'), width: '20%', hideBelowMd: true },
              { id: 'how', header: t('rules.col.howItTrades'), width: '34%', clip: true },
              { id: 'since', header: t('rules.col.inForceSince') },
            ]}
            rows={rows}
          />
        )}
      </div>
    )
  } else if (view === 'features') {
    const flags: FlagRow[] = await listFlags(session)
    const formLabels = await adminFormLabels(locale, withQuery(routes.admin.rules, { view: 'features' }))
    const real = flags.filter((f) => f.key in FEATURES)
    body = (
      <div className="grid max-w-3xl grid-cols-1 gap-3" data-template="table" data-admin-rules="features">
        <KeyValueList
          items={real.map((f) => ({
            label: (
              <span title={f.key} data-code={f.key}>
                {t(FEATURES[f.key] as never)}
              </span>
            ),
            value: (
              <span className="flex flex-wrap items-center justify-between gap-3" data-flag={f.key} data-enabled={String(f.enabled)}>
                <span>
                  {f.enabled ? t('rules.feature.on') : t('rules.feature.off')}
                  {f.updatedAt ? (
                    <span className="text-muted-foreground">
                      {' · '}
                      <Stamp iso={f.updatedAt} mode="date" />
                    </span>
                  ) : null}
                </span>
                <AdminForm action={setFlagAction} hidden={{ key: f.key, enabled: String(!f.enabled) }} labels={formLabels}>
                  <SubmitButton label={f.enabled ? t('flags.disable') : t('flags.enable')} pendingLabel={t('shared.submitting')} size="sm" />
                </AdminForm>
              </span>
            ),
          }))}
        />
      </div>
    )
  } else if (view === 'roles') {
    const familyOf = (p: Permission) => p.slice(0, p.indexOf('.'))
    const header = (f: (typeof FAMILIES)[number]) => (f === 'halt' ? rt('common.staff.halt.title') : rt(`nav.areas.${f}`))
    const rows: AdminRow[] = OPERATING_ROLES.map((role) => {
      const held = PERMS[role] ?? []
      const cells: Record<string, ReactNode> = { role: <span title={role} data-code={role}>{roleName(t, role)}</span> }
      for (const f of FAMILIES) {
        const n = held.filter((p) => familyOf(p) === f).length
        // A family the role holds nothing of draws nothing (a zero count is not drawn).
        cells[f] = n === 0 ? null : <CountCell n={n} />
      }
      return { key: role, cells, mobile: { title: roleName(t, role), meta: FAMILIES.filter((f) => held.some((p) => familyOf(p) === f)).map(header).join(' · ') } }
    })
    body = (
      <div className="grid grid-cols-1 gap-4" data-template="table" data-admin-rules="roles">
        <AdminTable
          where="admin:rules:roles"
          regionLabel={t('rules.views.roles')}
          labels={labels.table}
          density="compact"
          columns={[{ id: 'role', header: t('users.role'), width: '30%' }, ...FAMILIES.map((f) => ({ id: f, header: header(f), align: 'right' as const }))]}
          rows={rows}
        />
        <Fold name="codes" summary={t('rules.roles.auditors')}>
          <dl className="m-0 grid grid-cols-1 gap-2 text-caption">
            {OPERATING_ROLES.map((role) => (
              <div key={role} className="grid grid-cols-1 gap-0.5">
                <dt className="font-medium">{roleName(t, role)}</dt>
                <dd className="m-0">
                  <code translate="no" className="break-all text-muted-foreground">
                    {(PERMS[role] ?? []).join(' · ')}
                  </code>
                </dd>
              </div>
            ))}
          </dl>
        </Fold>
      </div>
    )
  }

  const sheetRule = sheetId ? (rules.find((r) => r.id === sheetId && r.current) ?? null) : null
  const add =
    view === 'instruments' && may('admin.instruments') ? (
      <Button asChild variant="outline">
        <Link href={withQuery(here, { sheet: 'new-rule' })} scroll={false} className="plain" data-add-rule="">
          {t('rules.add.open')}
        </Link>
      </Button>
    ) : undefined

  return (
    <AdminFrame
      locale={locale}
      current={routes.admin.rules}
      title={t('rules.title')}
      aside={
        <>
          {views}
          {add}
        </>
      }
    >
      {body}
      {newRule ? <AdminNewRuleSheet locale={locale as Locale} closeHref={here} selfHref={withQuery(here, { sheet: 'new-rule' })} /> : null}
      {sheetId ? <AdminRuleSheet locale={locale as Locale} id={sheetId} rule={sheetRule} closeHref={here} selfHref={withQuery(here, { sheet: 'rule', id: sheetId })} /> : null}
    </AdminFrame>
  )
}

/** A count in a matrix cell: a number reaches the page only through the figure components. */
function CountCell({ n }: { n: number }) {
  return (
    <span data-count={String(n)}>
      <Rate v={String(n)} unit="count" decimals={0} />
    </span>
  )
}
