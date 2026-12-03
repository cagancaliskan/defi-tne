/* <WeeklySheet> — one weekly summary, as it was built and sent, opened over Reports:
   `/register/reports?sheet=weekly&week=2026-08-31` (W3-L5, 26 Sep 2026; w3-register.md §4.7
   "Weekly summary sheet"; DESIGN-DIRECTION T3; BUILD-SPEC-W3-7 §7.2 S11, V34).

   The mail's link lands here (`mail.digest.weekly.body`: "…under Reports"), and so does every
   old `/register/alerts/digest/<week>` bookmark once B1-R's RETIRED row carries it. It is the
   customer's "Weekly summary" — never "Friday", and never the staff's "Weekly review" (V34).

   THE T3 ANATOMY, and what this sheet puts in each slot:
     title       "Weekly summary · week of 31 Aug 2026"; its one chip (Sent, or Not sent yet) is the
                 sheet's status line under the title (Round 4 · polish §1.9);
     caption     "As built and sent. Nothing here is recomputed." — the stored body is the
                 record (05 §2.8); nothing below is read from today's tables;
     one number  what was committed in total, with the count of commitments ending within ninety
                 days as its one fact — two figures before the first fold (T3: at most three);
     next step   the week's one recommended action, as a sentence and a button: "Open {subject}"
                 opens the commitment of that exact label (else Commitments); a stopped source
                 opens the sources; "nothing crossed a threshold" is the sentence alone
                 (`data-sheet-nothing`);
     folds       This week's spend · the commitments most likely to go unused · Blended price ·
                 Cache and reasoning · Data completeness · Scheduled (the week, the send time
                 and its time zone, and the fallback note when the zone was not known).

   A week with no stored summary (an old link, a typed date) is one sentence, never an empty
   frame and never a zero. A body in a shape this build cannot read is the same sentence: the
   sheet will not recompute what was sent.

   21st.dev (searched 26 Sep 2026, "weekly summary email digest panel one number recommended
   action"): #27135 Notification Panel, #22227 Digest Frequency, #29338, #19857, #21497, #20074,
   #340, #31727 — notification feeds, frequency pickers, alerts and newsletter bands; none shows
   a stored summary. The house <RouteSheet>, <KeyValueList> (#25162) and <Fold> are the sheet. */
import { getTranslations } from 'next-intl/server'

import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { Rate } from '@/components/figure/rate'
import { StateChip } from '@/components/figure/state-chip'
import { Stamp } from '@/components/figure/stamp'
import type { RegisterPage } from '@/components/register/frame'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { dateOnly } from '@/lib/fmt/fmt-v0'
import { weeklySummary, type WeeklySummary } from '@/lib/queries/register/reports'
import type { RecommendedAction } from '@/lib/report/digest-plan'
import { digestView } from '@/lib/report/digest-view'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'

type T = Awaited<ReturnType<typeof getTranslations<'register'>>>

/** "Weekly summary · week of 31 Aug 2026" — the table row and the sheet title both. */
export function weeklyTitle(t: T, weekStart: string): string {
  return t('reports.row.weekly', { date: dateOnly(weekStart) })
}

/** Sent is done; not sent yet is still on its way (ADR-0010 §7). */
export function sentChip(t: T, sentAt: string | null) {
  return sentAt ? <StateChip code="sent" gloss={t('reports.weekly.sent')} tone="done" /> : <StateChip code="not_sent" gloss={t('reports.weekly.notSent')} tone="progress" />
}

/** Where the recommended action's button goes, and its words; null draws the sentence alone.
 *  Pure, so the three cases are unit-tested (tests/unit/components/register/reports.test.ts). */
export function recommendedTarget(action: RecommendedAction, subjectCommitmentId: string | null): { kind: 'commitment' | 'sources'; href: string } | null {
  switch (action.code) {
    case 'lock_imminent':
    case 'review_stranding':
      if (!action.subject) return null
      return { kind: 'commitment', href: subjectCommitmentId ? routes.register.commitment(subjectCommitmentId) : routes.register.commitments }
    case 'fix_ingest':
      return { kind: 'sources', href: settingsHref('connections') }
    case 'none':
      return null
  }
}

export async function WeeklySheet({ page, week, closeHref }: { page: RegisterPage; week: string; closeHref: string }) {
  const tenant = page.tenant
  const summary = tenant ? await weeklySummary(tenant, week) : null
  const t = await getTranslations('register')
  const a = await getTranslations('alerts')
  const c = await getTranslations('common')
  const title = weeklyTitle(t, week)

  return (
    <RouteSheet
      kind="weekly"
      id=""
      closeHref={closeHref}
      title={<span data-sheet-title="">{title}</span>}
      status={summary ? sentChip(t, summary.sentAt) : undefined}
      description={a('digest.lede')}
      descriptionHidden
      closeLabel={c('sheet.close')}
    >
      {summary && summary.body ? (
        <WeeklyBody page={page} summary={summary as WeeklySummary & { body: NonNullable<WeeklySummary['body']> }} />
      ) : (
        <div data-template="record" data-weekly-sheet={week} className="flex flex-col gap-5">
          <p className="m-0 text-body" data-sheet-nothing="">
            {a('digest.empty')}
          </p>
        </div>
      )}
    </RouteSheet>
  )
}

async function WeeklyBody({ page, summary }: { page: RegisterPage; summary: WeeklySummary & { body: NonNullable<WeeklySummary['body']> } }) {
  const t = await getTranslations('register')
  const a = await getTranslations('alerts')
  const b = summary.body
  const v = digestView(b)
  const fl = page.figureLabels
  const mh = page.methodHref
  const action = b.recommendedAction
  const target = recommendedTarget(action, summary.subjectCommitmentId)
  const sentence = a(`digest.action.${action.code}`, { subject: action.subject ?? '' })
  const button =
    target === null ? null : target.kind === 'sources' ? t('alerts.open.sources') : t('reports.weekly.open', { subject: action.subject ?? '' })

  return (
    <div data-template="record" data-weekly-sheet={b.weekStart} data-digest={b.weekStart} className="flex flex-col gap-5">
      <p className="m-0 text-footnote text-muted-foreground">{a('digest.lede')}</p>

      <div data-sheet-number="">
        <div className="text-display font-semibold">
          <Figure o={v.committed} where="register:reports:weekly:committed" labels={fl} methodHref={mh} />
        </div>
        <p className="m-0 mt-0.5 text-footnote text-muted-foreground">{t('reports.weekly.number')}</p>
      </div>

      <KeyValueList
        bordered={false}
        className="-mx-3.5"
        items={[{ label: a('digest.expiryWall'), value: <Figure o={v.expiryWall} where="register:reports:weekly:wall" labels={fl} methodHref={mh} /> }]}
      />

      <div className="flex flex-col items-start gap-3">
        {/* The recommended action is a sentence, never a chip (a chip is at most two words). */}
        <p
          className="m-0 max-w-[60ch] text-body"
          data-recommended={action.code}
          data-code={action.code}
          {...(button ? { 'data-sheet-next': '' } : { 'data-sheet-nothing': '' })}
        >
          {sentence}
        </p>
        {target && button ? (
          <Button asChild data-recommended-open={target.kind}>
            <Link href={target.href}>{button}</Link>
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        <Fold name="week-spend" summary={a('digest.s2')}>
          <KeyValueList
            bordered={false}
            className="-mx-3.5"
            items={[
              { label: a('digest.s2'), value: <Figure o={v.weekSpend} where="register:reports:weekly:spend" labels={fl} methodHref={mh} /> },
              { label: a('digest.band'), value: <Figure o={v.band} where="register:reports:weekly:band" labels={fl} methodHref={mh} /> },
            ]}
          />
        </Fold>

        {/* Nothing likely to go unused this week is not a region (Wave 1). */}
        {v.top.length > 0 ? (
          <Fold name="unused" summary={a('digest.s3')}>
            <ol className="m-0 list-none p-0">
              {v.top.map((x, i) => (
                <li key={`${x.label}${i}`} className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border py-2.5 text-body last:border-b-0">
                  <span>{x.label}</span>
                  <span className="flex items-baseline gap-3">
                    <FigureCell o={x.value} column={{ unit: 'USD', decimals: 0 }} where={`register:reports:weekly:top:${i}`} labels={fl} />
                    <span className="text-caption text-muted-foreground">
                      {a('digest.lock')} {x.lockDate ? <Stamp iso={x.lockDate} mode="dateOnly" /> : '—'}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </Fold>
        ) : null}

        <Fold name="blended" summary={a('digest.s4')}>
          <KeyValueList
            bordered={false}
            className="-mx-3.5"
            items={[
              { label: a('digest.s4'), value: <Figure o={v.blended} where="register:reports:weekly:blended" labels={fl} methodHref={mh} /> },
              { label: a('digest.wow'), value: <Figure o={v.wow} where="register:reports:weekly:wow" labels={fl} methodHref={mh} /> },
              { label: a('digest.decile'), value: b.panelDecile === null ? a('digest.noPanel') : <Rate v={String(b.panelDecile)} unit="count" decimals={0} /> },
            ]}
          />
        </Fold>

        <Fold name="cache" summary={a('digest.s5')}>
          <KeyValueList
            bordered={false}
            className="-mx-3.5"
            items={[
              { label: a('digest.cacheHit'), value: <Figure o={v.cacheHit} where="register:reports:weekly:cache" labels={fl} methodHref={mh} /> },
              { label: a('digest.reasoning'), value: <Figure o={v.reasoning} where="register:reports:weekly:reasoning" labels={fl} methodHref={mh} /> },
              { label: a('digest.mover'), value: b.largestCacheMover ?? a('digest.noMover') },
            ]}
          />
        </Fold>

        <Fold name="completeness" summary={a('digest.s6')}>
          <Figure o={v.completeness} where="register:reports:weekly:completeness" labels={fl} methodHref={mh} />
        </Fold>

        {/* When it went out, in the organisation's own zone (Monday 08:00, 05 §2.8). */}
        <Fold name="sent" summary={a('digest.scheduled')} hint={<Stamp iso={summary.scheduledFor} />}>
          <KeyValueList
            bordered={false}
            className="-mx-3.5"
            items={[
              {
                label: a('digest.period'),
                value: (
                  <>
                    <Stamp iso={b.weekStart} mode="dateOnly" /> – <Stamp iso={b.weekEnd} mode="dateOnly" />
                  </>
                ),
              },
              {
                label: a('digest.scheduled'),
                value: (
                  <>
                    <Stamp iso={summary.scheduledFor} />{' '}
                    <span translate="no">{b.tz}</span>
                  </>
                ),
              },
              { label: a('digest.sent'), value: summary.sentAt ? <Stamp iso={summary.sentAt} /> : a('digest.notSent') },
            ]}
          />
          {b.tzFallback ? (
            <p className="m-0 mt-2 text-footnote text-muted-foreground" data-tz-fallback="">
              {a('digest.tzFallback')}
            </p>
          ) : null}
        </Fold>
      </div>
    </div>
  )
}
