/* The capacity region — what a seat that buys can buy, and how (W2, BUILD-SPEC §3.3 "Capacity
   region"; DECISIONS-SPEC §3.3 L3: "Price chart →"; charts-audience §7.2).

     Capacity [OpenAI capacity commitment · US East ▾]
     Ask sellers for prices. They stay sealed until your deadline.            [Ask for prices]
     List rate $1.00 per unit · [Tell me when this is offered]  ⋯ (Activity · Price chart)

   The picker (every width) offers the board's OPEN instruments, each with how it trades; then
   ONE sentence for the instrument's mode:
     · desk    — "Arranged by the T&E desk. Your desk contact is {name}." (the name from
                 lib/queries/market/desk-contact.ts), else "…The desk brings offers to you.";
     · rfq     — "Ask sellers for prices…" and the region's ONE filled button, Ask for prices
                 (`routes.market.ask(i)`, the Ask sheet — W2-L5's), for a seat that asks;
     · posted  — "Sellers post prices." and the Offers table (./offers-table.tsx).
   Then one muted line: the list rate (a quiet <Figure>) and, for a seat that buys
   (`quote.accept`, this session) at Buy verification or above, the switch "Tell me when this is
   offered" (Round 3 · Stage 6, 0915; components/market/follow-switch.tsx), read from the
   person's own row in their own tenant session (`myWants`) — and at its end ONE "⋯"
   (Round 4 · D7): "Activity" (the activity sheet) and, for a seat that may see a price chart,
   "Price chart" to its series. They were two links on the line; the page's budget is six
   controls above the rows (e2e/budgets.ts P17), and the chart stays two clicks away.

   BELOW BUY VERIFICATION the book is not read at all (marketData): one sentence says what
   unlocks it — "Apply for it first." with a link for a viewer who can apply, "An owner or
   admin applies for it." for everyone else, "an identity check" for a personal account
   (`variant()`, lib/ui/audience.ts). Gate first. */
import { getTranslations } from 'next-intl/server'
import type { JSX, ReactNode } from 'react'

import { InlineLink } from '@/components/app/inline-link'
import { MoreMenu, type MoreMenuItem } from '@/components/app/more-menu'
import { InstrumentSelect, type InstrumentOption } from '@/components/app/instrument-select'
import { Figure } from '@/components/figure/figure'
import { FollowSwitch } from '@/components/market/follow-switch'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { decimalsFor, instrumentRateUnit } from '@/lib/index/observations'
import { myWants } from '@/lib/market/wants'
import { marketHref, type MarketData, type MarketState } from '@/lib/queries/market/workspace'
import { obs } from '@/lib/queries/market-seller/observations'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { regionLabel } from '@/lib/ui/labels'
import { figureLabels, glosses } from '../_components/labels'
import { marketGate } from '../_components/market-frame'
import { OffersTable } from './offers-table'

export async function CapacityRegion({ d, base, methodHref }: { d: MarketData; base: MarketState; methodHref: string }): Promise<JSX.Element | null> {
  const gate = await marketGate({ current: routes.market.root })
  if (!gate.ok) return null

  const plan = d.plan.capacity
  if (!plan) return null
  const w = await getTranslations('market-common')
  const s = await getTranslations('market-seller')
  const ch = await getTranslations('charts')
  const t = await getTranslations()
  const card = d.card
  if (!card || !d.i) {
    return (
      <p data-capacity-none="" className="m-0 text-body text-muted-foreground">
        {w('capacity.none')}
      </p>
    )
  }

  const g = await glosses()
  const nameOf = (i: string, region: string) => `${g.instrument(i)} · ${regionLabel(t, region)}`
  const options: InstrumentOption[] = d.board.map((c) => ({
    value: marketHref({ ...base, i: c.instrument, page: null }),
    label: nameOf(c.instrument, c.region),
    description: w(`capacity.option.${c.priceMode}`),
  }))
  const current = options[d.board.findIndex((c) => c.instrument === card.instrument)]?.value

  const picker = (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
      <h2 className="m-0 text-callout font-medium">{w('capacity.label')}</h2>
      <InstrumentSelect options={options} value={current} label={w('capacity.select')} />
    </div>
  )

  if (plan.bookClosed) {
    return (
      <>
        {picker}
        <p data-book-closed="" className="m-0 text-body">
          {w(plan.bookClosed.key)}
          {plan.bookClosed.fix ? (
            <>
              {' '}
              <InlineLink href={settingsHref('company', { sheet: 'verify' })}>{s('gate.tierAction')}</InlineLink>
            </>
          ) : null}
        </p>
      </>
    )
  }

  const how =
    card.priceMode === 'desk'
      ? d.deskContact
        ? w('capacity.how.desk', { name: d.deskContact })
        : w('capacity.how.deskUnnamed')
      : card.priceMode === 'rfq'
        ? w('capacity.how.rfq')
        : w('capacity.how.posted')

  const fl = await figureLabels()
  const rate = d.reference?.listRate ?? null
  const facts: ReactNode[] = []
  if (rate) {
    const unit = instrumentRateUnit(rate.unit, rate.currency)
    facts.push(
      <span key="rate" className="inline-flex items-baseline gap-1.5">
        <span>{w('capacity.listRate')}</span>
        <Figure
          o={obs(rate.rate, { unit, decimals: decimalsFor(unit), observedAt: rate.observedAt, sourceKind: rate.rateBasis === 'list' ? 'posted' : 'derived', quality: rate.rateBasis === 'list' ? 'measured' : 'derived', method: '#corridor' })}
          where="market:capacity:list-rate"
          labels={fl}
          methodHref={methodHref}
        />
      </span>,
    )
  }
  /* D7: the rare links, in one ⋯ at the line's end. */
  const rare: MoreMenuItem[] = [{ label: w('capacity.activity'), href: marketHref({ ...base, sheet: 'activity' }), testId: 'more-activity', marker: 'activity-link' }]
  if (d.chartHref) rare.push({ label: ch('link.priceChart'), href: d.chartHref, testId: 'more-price-chart', marker: 'chart-link' })
  /* "Tell me when this is offered" (0915): a seat that buys, at Buy verification or above (the
     book is open — `bookClosed` returned above). This session must be able to act (`act.lift`):
     an impersonated session is offered no switch. */
  if (d.act.lift) {
    const mine = await myWants(gate.tenant).catch(() => null)
    if (mine) {
      facts.push(
        <FollowSwitch
          key="follow"
          side="buy"
          instrument={card.instrument}
          following={mine.buy.has(card.instrument)}
          compact
          labels={{
            label: w('follow.offered'),
            saved: w('follow.saved'),
            refused: { instrument_not_open: w('follow.refused.instrument_not_open'), tier_required: w('follow.refused.tier_required'), impersonation_refused: w('follow.refused.impersonation_refused'), permission_denied: w('follow.refused.permission_denied') },
            fallback: w('follow.failed'),
          }}
        />,
      )
    }
  }

  return (
    <>
      {picker}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p data-capacity-how={card.priceMode} className="m-0 text-body">
            {how}
          </p>
          {/* A <div>, never a <p>: the list rate is a <Figure>, whose root is a <div>. A <div>
              inside a <p> is invalid HTML, so the browser closes the <p> early, the server's
              markup no longer matches React's tree, and hydration fails (React #418) on every
              Market page that shows a list rate. `max-w-(--text-measure)` keeps the <p>'s
              base measure (app/globals.css). */}
          <div data-capacity-facts="" className="m-0 flex max-w-(--text-measure) flex-wrap items-center gap-x-2 gap-y-1 text-footnote text-muted-foreground">
            {facts.map((f, k) => (
              <span key={k} className="inline-flex items-baseline gap-2">
                {k > 0 ? <span aria-hidden="true">·</span> : null}
                {f}
              </span>
            ))}
            <MoreMenu label={w('capacity.more')} items={rare} name="capacity" />
          </div>
        </div>
        {plan.ask ? (
          <Button asChild>
            <Link href={routes.market.ask(card.instrument)} scroll={false} data-ask-prices="">
              {w('capacity.ask')}
            </Link>
          </Button>
        ) : null}
      </div>
      {card.priceMode === 'posted' && d.offers ? (
        <OffersTable
          rows={d.offers.rows}
          ownIds={d.offers.ownIds}
          unit={card.unit}
          instrumentName={g.instrument(card.instrument)}
          canBuy={plan.buy}
          canSignNda={d.act.lift}
          now={d.now}
        />
      ) : null}
    </>
  )
}
