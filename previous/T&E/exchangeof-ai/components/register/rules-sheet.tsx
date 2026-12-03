/* <RulesSheet> — the spending rules, opened over Spend: `/register/spend?sheet=rules` (W3-L4, 26 Sep
   2026; w3-register.md §4.6 "Rules sheet"; BUILD-SPEC-W3-7 §7.2 S09, T3). /register/attribution
   retires into it at the batch's closing gate (`RETIRED`, §3.7).

   A rule stamps a team and a workload on usage lines as they LOAD. Usage lines are append-only
   (Invariant 15), so a new rule applies from the next update onward and never rewrites history —
   and the sheet says so in the one sentence every reader meets, before the rules themselves.

   In order:
     1. "Largest project without a rule: {project}, {amount}. Add a rule for it." — only when one
        exists. Only the first row of `attributionRules().unmapped` is a true figure: the query
        caps the tail at twenty rows, and a count or a sum over it would be a number about the cap.
     2. The rule sentence (`attribution.rulesNote`). It is the sheet's next step for a seat that
        writes rules (`data-sheet-next`) and its standing reason for one that reads them
        (`data-sheet-nothing`): no filled button is drawn for either (T3: "exactly 1, or a reason").
     3. The rules: Match (in words, "Project: acme-search") · Workload · Team, a state column only
        while some rule is off, and for a writer the row's `⋯` with Disable or Enable
        (<RuleMenu>). No rule yet: no table — an empty table is a sentence, and 2. is it.
     4. For a writer, two closed folds: "Add rule" (<RuleForm>) and "Add workload"
        (<WorkloadForm>) — the forms /register/attribution drew open, one step away here so the
        sheet opens on what is, not on six empty inputs.

   The unmapped-projects bar chart does not come along: a chart draws only in the rule-8 places,
   and Spend is not one (Q1). What it showed is the "Not attributed" row of Spend by project.

   Reads under the reader's tenant session (`attributionRules`), in its own keyed <Suspense>. */
import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'

import { Fold } from '@/components/app/fold'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { Figure } from '@/components/figure/figure'
import { StateChip } from '@/components/figure/state-chip'
import type { RegisterPage } from '@/components/register/frame'
import { METHOD, moneyObs } from '@/components/register/obs'
import { fillParts } from '@/components/register/sentence'
import { RuleForm, WorkloadForm } from '@/components/register/small-forms'
import { RuleMenu, SpendTable, type SpendColumn, type SpendTableRow } from '@/components/register/spend-table'
import { clock } from '@/lib/clock'
import { attributionRules } from '@/lib/queries/register/governance'

/* A rule matches on one of four fields; each reads as the column name a reader already knows
   from the tables (`register.col.*`), never as `project_ref=…`. */
const FIELD_LABEL = { project_ref: 'col.project', model: 'col.model', account_ref: 'col.account', provider: 'col.provider' } as const
const isRuleField = (f: string): f is keyof typeof FIELD_LABEL => f in FIELD_LABEL

export async function RulesSheet({ page, closeHref }: { page: RegisterPage; closeHref: string }) {
  const t = await getTranslations('register')
  const c = await getTranslations('common')
  return (
    <RouteSheet kind="rules" id="" closeHref={closeHref} title={t('spend.rules')} description={t('attribution.rulesNote')} descriptionHidden closeLabel={c('sheet.close')}>
      <Suspense key="rules" fallback={<GhostRecord rows={4} cols={1} />}>
        <RulesBody page={page} />
      </Suspense>
    </RouteSheet>
  )
}

async function RulesBody({ page }: { page: RegisterPage }) {
  const t = await getTranslations('register')
  const tenant = page.tenant
  if (!tenant) return null
  const data = await attributionRules(tenant)
  const now = clock().iso()
  const canWrite = page.can('register.commitment.write')
  const fieldName = (f: string) => (isRuleField(f) ? t(FIELD_LABEL[f]) : f)
  const matchText = (m: Record<string, string>) =>
    Object.entries(m)
      .map(([field, value]) => `${fieldName(field)}: ${String(value)}`)
      .join(' · ')

  /* Every rule on — one rule included — and the state column would say one thing on every row,
     so it is not drawn. A rule that is off brings it back, and its row says "no longer applied". */
  const allActive = data.rules.every((r) => r.active)
  const largest = data.unmapped[0] ?? null

  const columns: SpendColumn[] = [
    { id: 'match', header: t('col.match'), width: '40%' },
    { id: 'workload', header: t('col.workload'), clip: true },
    { id: 'team', header: t('col.team'), clip: true },
    ...(allActive ? [] : [{ id: 'active', header: t('col.state') }]),
    ...(canWrite ? [{ id: 'menu', header: t('col.actions'), width: '3rem' }] : []),
  ]
  const rows: SpendTableRow[] = data.rules.map((r) => {
    const chip = <StateChip code={r.active ? 'active' : 'inactive'} gloss={r.active ? t('attribution.active') : t('attribution.inactive')} tone={r.active ? 'done' : 'neutral'} />
    return {
      key: r.id,
      cells: {
        /* One line per field=value pair, the field in words and the value as the customer wrote it.
           The order number travels in `title` and `data-seq`: the rows are already in that order. */
        match: (
          <span className="flex flex-col" title={`${t('col.seq')} ${r.seq}`} data-seq={r.seq}>
            {Object.entries(r.match).map(([field, value]) => (
              <span key={field} data-field={field}>
                <span className="text-muted-foreground">{fieldName(field)}:</span>{' '}
                <span translate="no" data-allow-digits>
                  {String(value)}
                </span>
              </span>
            ))}
          </span>
        ),
        workload: r.workloadKey ? (
          <span translate="no" data-allow-digits>
            {r.workloadKey}
          </span>
        ) : (
          '—'
        ),
        team: r.team ? (
          <span translate="no" data-allow-digits>
            {r.team}
          </span>
        ) : (
          '—'
        ),
        active: chip,
        menu: canWrite ? (
          <RuleMenu ruleId={r.id} active={r.active} locale={page.locale} label={matchText(r.match)} item={r.active ? t('attribution.disable') : t('attribution.enable')} banner={page.banner} />
        ) : null,
      },
      mobile: {
        title: (
          <span translate="no" data-allow-digits>
            {matchText(r.match)}
          </span>
        ),
        chip: allActive ? undefined : chip,
        meta: [r.workloadKey, r.team].filter(Boolean).join(' · ') || undefined,
      },
    }
  })

  return (
    <div data-template="record" data-spend-rules="" className="flex flex-col gap-5">
      {largest && largest.costUsd !== null ? (
        /* A <div>, not a <p>: a <Figure> is a block frame, and a <p> cannot hold one. */
        <div className="m-0 text-body" data-largest-unmapped="">
          {fillParts(t.raw('attribution.largestUnmapped') as string, {
            project: (
              <span className="font-medium" translate="no" data-allow-digits>
                {largest.projectRef}
              </span>
            ),
            amount: (
              <Figure
                o={{ ...moneyObs(largest.costUsd, 'USD', { observedAt: now, quality: 'measured', method: METHOD.dtok }), decimals: 0 }}
                where="register:spend:rules:largest-unmapped"
                labels={page.figureLabels}
                methodHref={page.methodHref}
              />
            ),
          })}
        </div>
      ) : null}

      <p className="m-0 max-w-[60ch] text-body" {...(canWrite ? { 'data-sheet-next': '' } : { 'data-sheet-nothing': '' })}>
        {t('attribution.rulesNote')}
      </p>

      {rows.length > 0 ? (
        <SpendTable where="register:spend:rules" regionLabel={t('spend.rules')} columns={columns} rows={rows} caption={{ observedAt: now }} labels={page.tableLabels} figureLabels={page.figureLabels} />
      ) : null}

      {canWrite ? (
        <div className="flex flex-col divide-y border-t [&>details]:py-3">
          <Fold name="add-rule" summary={t('attribution.addRule')}>
            <RuleForm
              locale={page.locale}
              /* The workload list is the select's options: its team rides in the option's label. */
              workloads={[{ value: '', label: '—' }, ...data.workloads.map((w) => ({ value: w.key, label: `${w.key} · ${w.displayName}${w.team ? ` · ${w.team}` : ''}` }))]}
              fields={(['project_ref', 'model', 'account_ref', 'provider'] as const).map((f) => ({ value: f, label: fieldName(f) }))}
              labels={{
                seq: t('col.seq'),
                field: t('attribution.field'),
                value: t('attribution.value'),
                workload: t('col.workload'),
                team: t('col.team'),
                submit: t('attribution.addRule'),
                submitting: t('common.working'),
                banner: page.banner,
              }}
            />
          </Fold>
          <Fold name="add-workload" summary={t('attribution.addWorkload')}>
            <WorkloadForm
              locale={page.locale}
              labels={{
                key: t('attribution.key'),
                keyHint: t('attribution.keyHint'),
                name: t('attribution.name'),
                team: t('col.team'),
                submit: t('attribution.addWorkload'),
                submitting: t('common.working'),
                banner: page.banner,
              }}
            />
          </Fold>
        </div>
      ) : null}
    </div>
  )
}
