'use client'
/* Details (spec §3.3.8): what the header row leaves out.
     · the latest published value, as a QUIET <Figure> (critique 2 B9: no density="full" here);
     · the series state, as a <StateChip> (published, suspended, de-listed — from the stored spans);
     · Key facts for the selected range: the highest and lowest published day, days published and
       how many were assessments — every number a <FigureCell>, no volume (we publish none);
     · Notices: the restatements and methodology changes in the range (real records only);
     · the page's own content (the mix, lane D1) and the `index.public.never` sentence. */
import { useTranslations } from 'next-intl'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { StateChip } from '@/components/figure/state-chip'
import { seriesTone } from '@/components/figure/state-groups'
import { inWindow, keyFacts, rangeWindow } from '@/lib/charts/shape'
import { useWorkspace } from '../context'
import { daysObservation } from '../observation'
import { Day } from '../text'
import { Phrase, RangeText } from '../words'
import { Facts, PanelHeading } from './facts'

export function Details() {
  const { props, state, published, obs, t } = useWorkspace()
  const ti = useTranslations('index')
  const p = props.primary
  const latest = published[published.length - 1]
  if (!latest) return null
  const w = rangeWindow(state.baseRange, props.today, published[0]!.t)
  const facts = keyFacts(inWindow(published, w))
  const open = p.spans.find((s) => s.to === null) ?? null
  const state_ = open ? open.kind : 'published'
  const column = { unit: p.unit, decimals: p.decimals }
  const notices = p.events.filter((e) => e.t >= w.from && e.t <= w.to).sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : 0))
  return (
    <div data-panel="details" className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <PanelHeading>{t('panel.details')}</PanelHeading>
        <Figure o={obs(latest)} where="chart:technical:details" methodHref={props.methodHref} labels={props.labels} className="text-callout font-semibold" />
        <div>
          <StateChip code={state_} gloss={ti(`states.${state_}`)} tone={seriesTone(state_)} />
        </div>
      </div>
      {facts ? (
        <section className="flex flex-col">
          <PanelHeading>
            <Phrase t={t} k="panel.keyFacts" nodes={{ range: <RangeText r={state.baseRange} t={t} /> }} />
          </PanelHeading>
          <Facts
            rows={[
              { key: 'high', label: t('panel.high'), value: <span className="flex items-baseline gap-2"><FigureCell o={obs(facts.high)} column={column} where="chart:details:high" labels={props.labels} /><span className="text-caption text-muted-foreground"><Day t={facts.high.t} /></span></span> },
              { key: 'low', label: t('panel.low'), value: <span className="flex items-baseline gap-2"><FigureCell o={obs(facts.low)} column={column} where="chart:details:low" labels={props.labels} /><span className="text-caption text-muted-foreground"><Day t={facts.low.t} /></span></span> },
              { key: 'days', label: t('panel.days'), value: <FigureCell o={daysObservation(facts.days, latest.publishedAt)} column={{ unit: 'count', decimals: 0 }} where="chart:details:days" labels={props.labels} /> },
              // A zero count is not drawn (the house checklist): no assessments, no row.
              ...(facts.assessments > 0 ? [{ key: 'assessments', label: t('panel.assessments'), value: <FigureCell o={daysObservation(facts.assessments, latest.publishedAt)} column={{ unit: 'count', decimals: 0 }} where="chart:details:assessments" labels={props.labels} /> }] : []),
            ]}
          />
        </section>
      ) : null}
      {notices.length ? (
        <section className="flex flex-col gap-1">
          <PanelHeading>{t('panel.notices')}</PanelHeading>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-footnote">
            {notices.map((e, i) => (
              <li key={`${e.kind}-${e.t}-${i}`}>
                {e.kind === 'methodology_change' ? (
                  <Phrase t={t} k="panel.methodFrom" nodes={{ version: <code className="font-mono text-caption">{e.version}</code>, date: <Day t={e.t} /> }} />
                ) : e.reason ? (
                  <Phrase t={t} k="legend.revisedOn" values={{ reason: e.reason }} nodes={{ date: <Day t={e.t} /> }} />
                ) : (
                  <Phrase t={t} k="panel.revisedAt" nodes={{ date: <Day t={e.t} /> }} />
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {props.details ? <div data-panel-extra>{props.details}</div> : null}
      <p className="m-0 text-caption text-muted-foreground">{ti('public.never')}</p>
    </div>
  )
}
