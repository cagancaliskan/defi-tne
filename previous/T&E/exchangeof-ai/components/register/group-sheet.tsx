/* <GroupSheet> — one group of Spend, opened over the page: `/register/spend?by=team&sheet=group&key=…`
   (W3-L4, 26 Sep 2026; w3-register.md §4.6 "Group sheet"; DESIGN-DIRECTION T3; BUILD-SPEC-W3-7 §7.2
   S08, T3).

   THE T3 ANATOMY, and what this sheet puts in each slot:
     title       the group's name — "Applied Research", "Anthropic", "Not attributed";
     one number  its spend over the ninety days, in whole dollars (an aggregate, §2.2), with one
                 muted caption: "Team · last ninety days";
     two facts   its share of all spend, and what a million tokens cost there — three figures
                 before the first fold, the T3 limit;
     next step   "Spending rules →": the rules decide where a line of spend lands, so they are
                 the one place a reader goes from here to change this number (`data-sheet-next`).
                 Nothing on this sheet is a filled button: Spend is read;
     folds       "By model" (or "By team" for a model: NEXT_DIMENSION) — the group's own split,
                 at most eight rows with its residual kept — and "Details": cache efficiency,
                 the reasoning ratio and completeness, the diagnostics the effective price is
                 always read beside (05 §2.4 ④), one step away.

   A key that spent nothing in the window — a stale bookmark, a typed URL — is one sentence
   (`data-sheet-nothing`), never an empty table and never a zero.

   THE SHEET READS ITS OWN DATA from `by` and `key`, in its own keyed <Suspense>, under the
   reader's tenant session (spend.ts `spendGroup`): the page hands it nothing it has read.

   21st.dev, searched 26 Sep 2026 ("side sheet detail panel one number key value facts
   breakdown"): #26146, #25002, #26142, #29196, #2643, #25010, #29195, #28879 — sheets with forms
   or shortcut lists, and stats grids (number boxes, which the product removed). The house
   <RouteSheet> (the shadcnspace/sheet-02 composition) and <KeyValueList> (#25162) are the sheet
   and its facts. */
import { getTranslations } from 'next-intl/server'
import { Suspense, type ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import type { RegisterPage } from '@/components/register/frame'
import { METHOD, moneyObs, pctObs, rateObs, ratioObs } from '@/components/register/obs'
import { SpendTable, type SpendTableRow } from '@/components/register/spend-table'
import { clock } from '@/lib/clock'
import { count } from '@/lib/fmt/fmt-v0'
import type { AppObservation } from '@/lib/fmt/figure'
import type { DeptFilter } from '@/lib/queries/register/department-filter'
import { missingKeyOf, spendDimension, spendGroup, visibleRows, type SpendDimension, type SpendRow } from '@/lib/queries/register/spend'
import { providerLabel } from '@/lib/ui/labels'

type T = Awaited<ReturnType<typeof getTranslations<'register'>>>

/** A dimension's word: the table's own column header ("Team", "Model"). */
export function dimensionWord(t: T, d: SpendDimension): string {
  return t(`col.${d}`)
}

/** A group's name as plain text: "Not attributed", a provider's name, or the customer's own key. */
export function spendKeyText(t: T, root: unknown, d: SpendDimension, row: { key: string; missing: boolean }): string {
  if (row.missing) return d === 'model' ? t('spend.unclassified') : t('spend.unattributed')
  return d === 'provider' ? providerLabel(root, row.key) : row.key
}

/** A group's name as a node. The customer's own key is an identifier — digits and all, never
 *  translated (`translate="no"`); the null key and a provider are words. */
export function spendKeyName(t: T, root: unknown, d: SpendDimension, row: { key: string; missing: boolean }): ReactNode {
  const text = spendKeyText(t, root, d, row)
  if (row.missing || d === 'provider') return text
  return (
    <span translate="no" data-allow-digits>
      {text}
    </span>
  )
}

/** The dTok method's version, as /register/price stamped its effective prices. */
const METHOD_VERSION = 'dtok-v0'

/** A group's three table figures. `observedAt` is the last ingest, else the render instant — the
 *  precedent every register page keeps. Spend is an aggregate, so it is whole dollars (§2.2). */
export function spendFigures(r: SpendRow, observedAt: string): { cost: AppObservation; share: AppObservation; rate: AppObservation } {
  const base = { observedAt, method: METHOD.dtok }
  return {
    cost: { ...moneyObs(r.costUsd, 'USD', { ...base, quality: 'measured', completenessPct: r.completenessPct }), decimals: 0 },
    share: pctObs(r.share, base),
    rate: rateObs(r.effectiveRate, { ...base, methodologyVersion: METHOD_VERSION, completenessPct: r.completenessPct }),
  }
}

export async function GroupSheet({
  page,
  by,
  groupKey,
  closeHref,
  rulesHref,
  dept,
}: {
  page: RegisterPage
  by: string | undefined
  groupKey: string
  closeHref: string
  rulesHref: string
  /** The department chip the table was narrowed by (Round 3 Stage 3); the group is narrowed alike. */
  dept?: DeptFilter
}) {
  const t = await getTranslations('register')
  const c = await getTranslations('common')
  const root = await getTranslations()
  const d = spendDimension(by)
  const missing = groupKey === missingKeyOf(d)
  const caption = t('spend.group.caption', { dimension: dimensionWord(t, d) })
  return (
    <RouteSheet
      kind="group"
      id=""
      closeHref={closeHref}
      title={<span data-sheet-title="">{spendKeyName(t, root, d, { key: groupKey, missing })}</span>}
      description={caption}
      descriptionHidden
      closeLabel={c('sheet.close')}
    >
      <Suspense key={`group:${d}:${groupKey}`} fallback={<GhostRecord rows={4} cols={1} />}>
        <GroupBody page={page} d={d} groupKey={groupKey} caption={caption} rulesHref={rulesHref} dept={dept} />
      </Suspense>
    </RouteSheet>
  )
}

async function GroupBody({
  page,
  d,
  groupKey,
  caption,
  rulesHref,
  dept,
}: {
  page: RegisterPage
  d: SpendDimension
  groupKey: string
  caption: string
  rulesHref: string
  dept?: DeptFilter
}) {
  const t = await getTranslations('register')
  const c = await getTranslations('common')
  const root = await getTranslations()
  const tenant = page.tenant
  const g = tenant ? await spendGroup(tenant, clock().today(), d, groupKey, dept) : null
  if (!g) {
    return (
      <div data-template="record" data-spend-group={d} className="flex flex-col gap-5">
        <p className="m-0 text-body" data-sheet-nothing="">
          {t('spend.emptyReadOnly')}
        </p>
      </div>
    )
  }

  const at = g.observedAt ?? clock().iso()
  const fl = page.figureLabels
  const mh = page.methodHref
  const own = spendFigures(g.facts, at)
  const next = g.split.by
  /* "By model". The word leads the Turkish phrase ("Model kırılımı") and follows "By" in English,
     where a column header's capital would sit mid-phrase — so English takes it in lower case.
     `toLowerCase()` is locale-invariant (scripts/lint-fmt.ts); a per-dimension key would retire
     this line (hand-off to the batch integrator). */
  const nextWord = page.locale === 'en' ? dimensionWord(t, next).toLowerCase() : dimensionWord(t, next)
  const { shown, more } = visibleRows(g.split.rows, false)
  const splitRows: SpendTableRow[] = shown.map((r) => {
    const f = spendFigures(r, at)
    return {
      key: `${r.missing ? 'missing' : 'key'}:${r.key}`,
      cells: { name: spendKeyName(t, root, next, r), cost: f.cost, share: f.share, rate: f.rate },
      mobile: {
        title: spendKeyName(t, root, next, r),
        chip: <FigureCell o={f.cost} column={{ unit: 'USD', decimals: 0 }} where="register:spend:group:split:cost" labels={fl} />,
        meta: (
          <>
            <FigureCell o={f.share} column={{ unit: '%', decimals: 1 }} where="register:spend:group:split:share" labels={fl} /> ·{' '}
            <FigureCell o={f.rate} column={{ unit: '$/M dTok', decimals: 2 }} where="register:spend:group:split:rate" labels={fl} />
          </>
        ),
      },
    }
  })

  return (
    <div data-template="record" data-spend-group={d} className="flex flex-col gap-5">
      <div data-sheet-number="">
        <div className="text-display font-semibold">
          <Figure o={own.cost} where="register:spend:group:cost" labels={fl} methodHref={mh} />
        </div>
        <p className="m-0 mt-0.5 text-footnote text-muted-foreground">{caption}</p>
      </div>

      <KeyValueList
        bordered={false}
        className="-mx-3.5"
        items={[
          { label: t('col.share'), value: <Figure o={own.share} where="register:spend:group:share" labels={fl} methodHref={mh} /> },
          { label: t('spend.col.perMillion'), value: <Figure o={own.rate} where="register:spend:group:rate" labels={fl} methodHref={mh} /> },
        ]}
      />

      <p className="m-0 text-body" data-sheet-next="">
        <InlineLink href={rulesHref}>{t('spend.rules')}</InlineLink>
      </p>

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        {shown.length > 0 ? (
          <Fold name="split" summary={t('spend.group.split', { dimension: nextWord })}>
            <div className="flex flex-col gap-2">
              <SpendTable
                where="register:spend:group:split"
                regionLabel={t('spend.group.split', { dimension: nextWord })}
                columns={[
                  { id: 'name', header: dimensionWord(t, next), width: '40%', clip: true },
                  { id: 'cost', header: t('col.spendUsd'), unit: 'USD', decimals: 0 },
                  { id: 'share', header: t('col.share'), unit: '%', decimals: 1 },
                  { id: 'rate', header: t('spend.col.perMillion'), unit: '$/M dTok', decimals: 2 },
                ]}
                rows={splitRows}
                caption={{ observedAt: at }}
                labels={page.tableLabels}
                figureLabels={fl}
              />
              {more > 0 ? <p className="m-0 text-footnote text-muted-foreground">{t('spend.more', { n: count(more) })}</p> : null}
            </div>
          </Fold>
        ) : null}
        <Fold name="details" summary={c('details')}>
          <KeyValueList
            bordered={false}
            className="-mx-3.5"
            items={[
              { label: t('col.cacheEfficiency'), value: <Figure o={ratioObs(g.facts.cacheEfficiency, { observedAt: at, method: METHOD.dtok, completenessPct: g.facts.completenessPct })} where="register:spend:group:cache" labels={fl} methodHref={mh} /> },
              { label: t('col.reasoningRatio'), value: <Figure o={ratioObs(g.facts.reasoningRatio, { observedAt: at, method: METHOD.dtok })} where="register:spend:group:reasoning" labels={fl} methodHref={mh} /> },
              {
                label: t('col.completeness'),
                value: <Figure o={pctObs(g.facts.completenessPct, { observedAt: at, method: METHOD.dtok, alreadyPct: true })} where="register:spend:group:completeness" labels={fl} methodHref={mh} />,
              },
            ]}
          />
        </Fold>
      </div>
    </div>
  )
}
