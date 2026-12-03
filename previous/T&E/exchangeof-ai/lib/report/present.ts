/* The report as a document: every title, sentence, table header and gap line in the
   report's own language, and every figure still an `AppObservation`. The HTML page renders
   figure cells through <Figure>/<FigureCell>; the PDF renders the same cells through
   `display()`; `flatten()` turns the whole presentation into strings for the golden test's
   PDF surface. One structure, so the two human surfaces cannot disagree about what a block
   contains or in which order (16 §8 blocks 0–9). */
import { AZURE_EXCHANGE_POLICY_CLIFF } from '@/domain/alerts'
import { BASE_WEIGHT, R_OUT, SIMPLIFICATIONS } from '@/domain/dtok'
import { DEFAULT_STRAND_PARAMS, WEAKNESSES, Z90 } from '@/domain/strand'
import type { AppObservation } from '@/lib/fmt/figure'
import { dateOnly, display, money, num, pct, stamp } from '@/lib/fmt/fmt-v0'
import { consumptionChart, expiryWall, type ChartGeometry } from './charts'
import { hasKey, type T } from './i18n'
import { HEADLINE_MAX_RECON_PCT, reportSubject, type Gap, type ReportViewModel } from './model'

export type Cell = string | { o: AppObservation; where: string; grey?: boolean } | { code: string; gloss: string }
export type Table = { key: string; head: string[]; rows: Cell[][]; numeric: boolean[]; caption?: string; empty?: string }
export type Block = {
  n: number
  anchor: string
  title: string
  lede?: string
  paras: string[]
  facts: { label: string; value: Cell }[]
  tables: Table[]
  charts: ChartGeometry[]
  list: string[]
  code: string[]
  notes: string[]
}

export type Presentation = {
  lang: ReportViewModel['lang']
  docTitle: string
  headline: { title: string; value: { o: AppObservation; where: string }; after: string; band: { o: AppObservation; where: string }; bandLabel: string; lock: string; stamp: string; suppressed: string | null }
  meta: { label: string; value: string }[]
  legacy: string | null
  blocks: Block[]
  routes: { title: string; items: string[]; note: string }
  footer: string
}

const BAND = 'p10–p90'

function gloss(t: T, group: string, code: string): { code: string; gloss: string } {
  const key = `gloss.${group}.${code}`
  // merge-messages guarantees en and tr carry the same keys, so presence is checked once
  return { code, gloss: hasKey('en', key) ? t(key) : '' }
}

function date(d: string | null, t: T): string {
  return d ? dateOnly(d) : t('common.none')
}

/** The reason a withheld figure prints instead of its value, in the report language. Set
 *  once per render (`present` is synchronous and not re-entrant). */
let withheldText: (reason: string) => string = (r) => r

function fig(o: AppObservation, where: string) {
  if (o.suppressed && !o.suppressed.show) return { o: { ...o, suppressed: { ...o.suppressed, show: withheldText(o.suppressed.reason) } }, where }
  return { o, where }
}

export function gapLine(g: Gap, t: T): string {
  const vars: Record<string, string> = {
    subject: g.subject ?? '',
    from: g.from && /^\d{4}-\d{2}-\d{2}$/.test(g.from) ? dateOnly(g.from) : (g.from ?? ''),
    to: g.to && /^\d{4}-\d{2}-\d{2}$/.test(g.to) ? dateOnly(g.to) : (g.to ?? ''),
    detail: g.detail ?? '',
  }
  return t(`gap.${g.code}`, vars)
}

export function present(vm: ReportViewModel, t: T): Presentation {
  const w = (slot: string) => `report:${vm.id}:${slot}`
  withheldText = (reason) => (hasKey('en', `suppressedReason.${reason}`) ? t(`suppressedReason.${reason}`) : reason)
  const block = (n: number, extra: Partial<Block>): Block => ({
    n,
    anchor: `block-${n}`,
    title: t(`block${n}.title`),
    paras: [],
    facts: [],
    tables: [],
    charts: [],
    list: [],
    code: [],
    notes: [],
    ...extra,
  })

  const s = vm.suppression
  const suppressedNote = s
    ? s.reason === 'recon_delta_unknown'
      ? t('suppressed.unknown')
      : t('suppressed.overBand', { delta: vm.block1.reconDelta.value === null ? '' : display({ ...vm.block1.reconDelta, signed: false }), band: pct(HEADLINE_MAX_RECON_PCT.toString(), 1), month: vm.block1.reconMonth ?? '' })
    : null

  const lock = vm.block0.lockDate
    ? vm.block0.lockPassed
      ? t('block0.lockPassed', { date: dateOnly(vm.block0.lockDate) })
      : t('block0.lockAhead', { date: dateOnly(vm.block0.lockDate) })
    : t('block0.lockNone')

  // ── 1 ──
  const b1 = block(1, {
    lede: t('block1.lede'),
    facts: [
      { label: t('block1.window'), value: vm.block1.windowFrom && vm.block1.windowTo ? `${dateOnly(vm.block1.windowFrom)} → ${dateOnly(vm.block1.windowTo)}` : t('common.none') },
      { label: t('block1.days'), value: fig(vm.block1.days, w('b1:days')) },
      { label: t('block1.completeness'), value: fig(vm.block1.completeness, w('b1:completeness')) },
      { label: t('block1.recon'), value: fig(vm.block1.reconDelta, w('b1:recon')) },
      { label: t('block1.reconVerdict'), value: gloss(t, 'recon', vm.block1.reconVerdict) },
      { label: t('block1.reconMonth'), value: vm.block1.reconMonth ?? t('common.none') },
      { label: t('block1.versions'), value: `${vm.versions.strand} · ${vm.versions.spread} · ${vm.versions.dtok} · ${vm.versions.lease}` },
    ],
    tables: [
      {
        key: 'sources',
        head: [t('col.provider'), t('col.account'), t('col.adapter'), t('col.lastSuccess')],
        numeric: [false, false, false, false],
        rows: vm.block1.sources.map((x) => [x.provider, x.displayName, x.adapter, x.lastSuccessAt ? stamp(x.lastSuccessAt) : t('common.none')]),
        empty: t('block1.noSources'),
      },
    ],
    list: vm.block1.missing.map((m) => t('block1.missing', { provider: m.provider, days: num(String(m.days), 0), from: dateOnly(m.from), to: dateOnly(m.to) })),
  })

  // ── 2 ──
  const b2 = block(2, {
    lede: t('block2.lede'),
    tables: [
      {
        key: 'commitments',
        head: [t('col.commitment'), t('col.provider'), t('col.kind'), t('col.amount'), t('col.endsOn'), t('col.rollover'), t('col.consumed'), t('col.remaining'), t('col.dataQuality')],
        numeric: [false, false, false, true, false, false, true, true, false],
        rows: vm.block2.rows.map((c) => [
          c.label,
          c.provider,
          { code: c.kind, gloss: '' },
          fig(c.amount, w(`b2:${c.id}:amount`)),
          dateOnly(c.endsOn),
          gloss(t, 'rollover', c.rollover),
          fig(c.consumed, w(`b2:${c.id}:consumed`)),
          fig(c.remaining, w(`b2:${c.id}:remaining`)),
          gloss(t, 'dataQuality', c.dataQuality),
        ]),
        empty: t('block2.none'),
      },
    ],
    list: vm.block2.rows.flatMap((c) =>
      c.clauses.map((q) => t(q.page === null ? 'block2.clause' : 'block2.clausePage', { commitment: c.label, field: q.field, quote: q.quote, page: q.page === null ? '' : num(String(q.page), 0) })),
    ),
    charts: [expiryWall({ title: t('block2.wallTitle'), asOf: vm.asOf, wall: vm.block2.wall, cliff: { date: AZURE_EXCHANGE_POLICY_CLIFF, label: t('block2.cliff', { date: dateOnly(AZURE_EXCHANGE_POLICY_CLIFF) }) } })],
    notes: [t('block2.confirmBack')],
  })

  // ── 3 ──
  const b3 = block(3, {
    lede: t('block3.lede'),
    charts: vm.block3.series.map((x) =>
      consumptionChart({
        title: x.label,
        currency: x.required.unit === 'TRY' ? 'TRY' : 'USD',
        observedCum: x.observedCum,
        p50Cum: x.p50Cum,
        remaining: x.remaining,
        observedName: t('block3.observed'),
        p50Name: t('block3.p50', { label: 'p50' }),
        remainingName: t('block3.amount'),
      }),
    ),
    tables: [
      {
        key: 'runrates',
        head: [t('col.commitment'), t('col.requiredPerDay'), t('col.observedPerDay')],
        numeric: [false, true, true],
        rows: vm.block3.series.map((x) => [x.label, fig(x.required, w(`b3:${x.commitmentId}:required`)), fig(x.observed, w(`b3:${x.commitmentId}:observed`))]),
        empty: t('block3.none'),
      },
    ],
    notes: s ? [t('block3.suppressedPaths')] : [],
  })

  // ── 4 ──
  const b4 = block(4, {
    lede: t('block4.lede'),
    tables: [
      {
        key: 'forecast',
        head: [t('col.commitment'), t('col.requiredPerDay'), t('col.observedPerDay'), t('col.p50', { label: 'p50' }), t('col.band', { band: BAND }), t('col.exhaustion'), t('col.lockDate'), t('col.quality'), t('col.daysObserved')],
        numeric: [false, true, true, true, true, false, false, false, true],
        rows: vm.block4.rows.map((x) => [
          x.label,
          fig(x.required, w(`b4:${x.commitmentId}:required`)),
          fig(x.observed, w(`b4:${x.commitmentId}:observed`)),
          fig(x.p50, w(`b4:${x.commitmentId}:p50`)),
          fig(x.band, w(`b4:${x.commitmentId}:band`)),
          date(x.exhaustionDate, t),
          x.lockDate ? (x.lockPassed ? t('block4.passed', { date: dateOnly(x.lockDate) }) : dateOnly(x.lockDate)) : t('common.none'),
          gloss(t, 'forecastQuality', x.quality),
          num(String(x.daysObserved), 0),
        ]),
        empty: t('block4.none'),
      },
    ],
    paras: [t('block4.method', { version: vm.versions.strand })],
    list: WEAKNESSES.map((k) => t(`method:strand.weakness.w${k.n}.title`, weaknessVars())),
    notes: vm.block4.rows.filter((x) => x.rollover === 'unknown' || x.ambiguity).map((x) => t('block4.ambiguity', { commitment: x.label })),
  })

  // ── 5 ──
  const b5 = block(5, {
    lede: t('block5.lede', { days: num(String(vm.block5.windowDays), 0) }),
    facts: [
      { label: t('block5.blended'), value: fig(vm.block5.blended, w('b5:blended')) },
      { label: t('block5.cacheEfficiency'), value: fig(vm.block5.cacheEfficiency, w('b5:cache')) },
      { label: t('block5.committedShare'), value: fig(vm.block5.committedShare, w('b5:committed')) },
      { label: t('block5.onDemandShare'), value: fig(vm.block5.onDemandShare, w('b5:ondemand')) },
    ],
    tables: [
      {
        key: 'families',
        head: [t('col.provider'), t('col.effectiveRate'), t('col.cost'), t('col.cacheEfficiency')],
        numeric: [false, true, true, true],
        rows: vm.block5.families.map((p) => [p.key, fig(p.rate, w(`b5:${p.key}:rate`)), fig(p.cost, w(`b5:${p.key}:cost`)), fig(p.cacheEfficiency, w(`b5:${p.key}:cache`))]),
        empty: t('block5.none'),
      },
    ],
  })

  // ── 6 ──
  const b6 = block(6, {
    lede: t('block6.basisLabel'),
    tables: [
      {
        key: 'position',
        head: [t('col.commitment'), t('col.realised'), t('col.sameMix'), t('col.cheapest'), t('col.cheapestProvider')],
        numeric: [false, true, true, true, false],
        rows: vm.block6.rows.map((p) => [p.label, fig(p.realised, w(`b6:${p.commitmentId}:realised`)), fig(p.sameMix, w(`b6:${p.commitmentId}:samemix`)), fig(p.cheapest, w(`b6:${p.commitmentId}:cheapest`)), p.cheapestProvider ?? t('common.none')]),
        empty: t('block6.none'),
      },
      {
        key: 'blast',
        caption: t('block6.blastCaption'),
        head: [t('col.provider'), t('col.model'), t('col.effectiveFrom'), t('col.oldRate'), t('col.newRate'), t('col.onDemandShare'), t('col.monthlyDelta'), t('col.overageBasis')],
        numeric: [false, false, false, true, true, true, true, false],
        rows: vm.block6.blast.map((b) => [
          b.provider,
          b.model,
          dateOnly(b.effectiveFrom),
          fig(b.oldRate, w(`b6:${b.model}:old`)),
          fig(b.newRate, w(`b6:${b.model}:new`)),
          fig(b.onDemandShare, w(`b6:${b.model}:share`)),
          fig(b.monthlyDelta, w(`b6:${b.model}:delta`)),
          { code: b.overageBasis, gloss: '' },
        ]),
        empty: t('block6.noBlast'),
      },
    ],
    notes: [t('block6.bothEffects'), t('block6.dollarInAppendix')],
  })

  // ── 7 ──
  const b7 = block(7, {
    lede: t('block7.lede', { standard: 'IFRS 16 B20' }),
    tables: [
      {
        key: 'lease',
        head: [t('col.commitment'), t('col.verdict'), t('col.framework'), t('col.precedent'), t('col.review')],
        numeric: [false, false, false, false, false],
        rows: vm.block7.rows.map((l) => [
          l.label,
          gloss(t, 'verdict', l.verdict),
          { code: l.framework, gloss: '' },
          l.precedent.join(' · ') || t('common.none'),
          l.reviewed && l.reviewedAt ? t('block7.reviewed', { at: stamp(l.reviewedAt) }) : t('block7.draft'),
        ]),
        empty: t('block7.none'),
      },
      {
        key: 'schedule',
        caption: t('block7.scheduleCaption'),
        head: [t('col.fiscalYear'), t('col.amount')],
        numeric: [false, true],
        rows: vm.block7.schedule.map((x) => [x.fiscalYear, fig(x.amount, w(`b7:${x.fiscalYear}`))]),
        empty: t('block7.noSchedule'),
      },
    ],
  })

  // ── 8 ──
  const b8 = block(8, { lede: t('block8.lede'), list: vm.block8.gaps.map((g) => gapLine(g, t)) })

  // ── 9 ──
  const weights = Object.entries(BASE_WEIGHT).map(([cls, v]) => [{ code: cls, gloss: '' }, num(v!.toString(), 2)] as Cell[])
  const rOut = Object.entries(R_OUT).map(([g, v]) => [{ code: `output · ${g}`, gloss: '' }, num(v.toString(), 2)] as Cell[])
  const b9 = block(9, {
    lede: t('block9.lede'),
    tables: [
      { key: 'weights', head: [t('col.billingClass'), t('col.weight')], numeric: [false, true], rows: [...weights, ...rOut] },
      {
        key: 'bias',
        caption: t('block9.biasCaption', { version: vm.versions.dtok }),
        head: [t('col.simplification'), t('col.consequence'), t('col.bias')],
        numeric: [false, false, false],
        rows: SIMPLIFICATIONS.map((_, i) => [t(`method:dtok.simplification.s${i + 1}.what`, simplificationVars()), t(`method:dtok.simplification.s${i + 1}.consequence`, simplificationVars()), t(`method:dtok.simplification.s${i + 1}.bias`, simplificationVars())]),
      },
      {
        key: 'spread',
        caption: t('block9.spreadCaption'),
        head: [t('col.commitment'), t('col.spreadTotal'), t('col.basisMix'), t('col.postedModelled')],
        numeric: [false, true, false, true],
        rows: vm.block9.spread.map((x) => [x.label, { ...fig(x.total, w(`b9:${x.commitmentId}:spread`)), grey: true }, { code: x.mixLiteral, gloss: '' }, fig(x.postedModelledShare, w(`b9:${x.commitmentId}:pm`))]),
        empty: t('block9.noSpread'),
      },
    ],
    code: [
      `model_version: ${vm.versions.strand}`,
      `L = ${num(DEFAULT_STRAND_PARAMS.L.toString(), 1)}   Z90 = ${Z90.toString()}`,
      'mu = mean(daily, last 28d);  sigma = sd(daily, last 56d)',
      'g28 = clamp(mean(last 28d) / mean(prior 28d), 0.5, 2.0);  gd = g28^(1/28)',
      'cum = sum(mu * gd^t, t < H) + step_changes;  sd = sigma * sqrt(H * L)',
      'p10, p50, p90 = cum - Z90*sd, cum, cum + Z90*sd',
      'expected_stranded = max(0, R - p50);  lock_date = first d with p_strand > 0.95',
    ],
    list: WEAKNESSES.map((k) => `${t(`method:strand.weakness.w${k.n}.title`, weaknessVars())} — ${t(`method:strand.weakness.w${k.n}.text`, weaknessVars())}`),
    facts: [
      { label: t('block9.inputHash'), value: { code: vm.inputHash ?? t('common.none'), gloss: '' } },
      { label: t('block9.versions'), value: { code: `${vm.versions.strand} · ${vm.versions.spread} · ${vm.versions.dtok} · ${vm.versions.lease} · ${vm.versions.fmt} · ${vm.versions.report}`, gloss: '' } },
    ],
    notes: [t('block9.unbacktested', { version: vm.versions.strand }), t('block9.greyed')],
  })

  return {
    lang: vm.lang,
    docTitle: t('doc.title', { tenant: reportSubject(vm.tenantName || t('doc.tenantUnknown'), vm.department) }),
    headline: {
      title: t('block0.title'),
      value: fig(vm.block0.expected, w('b0:expected')),
      after: vm.block0.expected.suppressed ? t('block0.afterSuppressed') : t('block0.after'),
      band: fig(vm.block0.band, w('b0:band')),
      bandLabel: t('block0.band', { band: BAND }),
      lock,
      stamp: t('block0.stamp', { tenant: vm.tenantName || t('doc.tenantUnknown'), date: dateOnly(vm.asOf), strand: vm.versions.strand, dtok: vm.versions.dtok }),
      suppressed: suppressedNote,
    },
    meta: [
      { label: t('meta.generated'), value: stamp(vm.generatedAt) },
      { label: t('meta.expires'), value: stamp(vm.expiresAt) },
      { label: t('meta.kind'), value: vm.kind },
      { label: t('meta.lang'), value: vm.lang },
    ],
    legacy: vm.legacy ? t('doc.legacy') : null,
    blocks: [b1, b2, b3, b4, b5, b6, b7, b8, b9],
    routes: { title: t('routes.title'), items: [t('routes.restructure'), t('routes.reallocate'), t('routes.accept')], note: t('routes.note') },
    footer: t('doc.footer', { hash: vm.inputHash ?? t('common.none') }),
  }
}

/** Placeholder values for the method copy: every number in a message is a `{placeholder}`
 *  (ADR-19), fed here from the constants the code actually uses. */
export function weaknessVars(): Record<string, string> {
  return {
    l: num(DEFAULT_STRAND_PARAMS.L.toString(), 0),
    tenants: '3',
    days: '120',
    lags: '14',
    min: '28',
    short: '21',
    formula: 'L = 1 + 2·Σ(k=1..14) ρ_k',
  }
}

export function simplificationVars(): Record<string, string> {
  return { w5m: '1.25', rho: '4.0', mult: '×2', share: '60%' }
}

/** One cell as the PDF prints it: the figure's display string (with its USD reference), or
 *  an enum code with its gloss. */
export function cellString(c: Cell): string {
  if (typeof c === 'string') return c
  if ('o' in c) return `${display(c.o)}${c.o.usdRef && !c.o.suppressed ? ` (USD ref. ${money(c.o.usdRef, 'USD', 2)})` : ''}`
  return c.gloss ? `${c.code} · ${c.gloss}` : c.code
}

/** Strings only — the golden test's PDF surface and a text dump for search. */
export function flatten(p: Presentation): string[] {
  const cell = cellString
  const out: string[] = [p.docTitle, `0 · ${p.headline.title}`, `${cell(p.headline.value)} ${p.headline.after}`, `${p.headline.bandLabel} ${cell(p.headline.band)}`, p.headline.lock, p.headline.stamp]
  if (p.headline.suppressed) out.push(p.headline.suppressed)
  if (p.legacy) out.push(p.legacy)
  for (const m of p.meta) out.push(`${m.label}: ${m.value}`)
  for (const b of p.blocks) {
    out.push(`${b.n} · ${b.title}`)
    if (b.lede) out.push(b.lede)
    out.push(...b.paras)
    for (const f of b.facts) out.push(`${f.label}: ${cell(f.value)}`)
    for (const tb of b.tables) {
      if (tb.caption) out.push(tb.caption)
      out.push(tb.head.join(' | '))
      if (tb.rows.length === 0 && tb.empty) out.push(tb.empty)
      for (const r of tb.rows) out.push(r.map(cell).join(' | '))
    }
    for (const c of b.charts) out.push(`[chart] ${c.title}${c.empty ? ' (empty)' : ''} · ${c.yTicks.map((y) => y.label).join(', ')} · ${c.xTicks.map((x) => x.label).join(', ')}`)
    out.push(...b.list, ...b.code, ...b.notes)
  }
  out.push(p.routes.title, ...p.routes.items, p.routes.note, p.footer)
  return out
}

