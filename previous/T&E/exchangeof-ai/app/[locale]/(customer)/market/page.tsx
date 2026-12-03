/* /market — THE MARKET, BY ROLE (Wave 2, BUILD-SPEC §3.3 and DECISIONS-SPEC §3.3; 25 Sep 2026).

   The workspace this replaces drew every seat the same five regions — instrument cards, a
   strip, a board, a ticket, a blotter — and let each reader find the part meant for them. The
   founder: "even a dumbass must be able to use it"; "never every fact on one screen". So the
   seat decides what is drawn (lib/queries/market/workspace.ts `marketPlan`), and nothing else:

     a seat that SELLS   "Sell capacity" in the header — or one sentence saying why not yet,
                         with a link only for a viewer who can fix it;
     a seat that BUYS    the capacity region: the picker, one sentence for how that capacity
                         trades, then the Offers (posted) or "Ask for prices" (requests) or the
                         desk contact (desk-brokered); the list rate, and one ⋯ with Activity
                         and Price chart (Round 4 · D7);
     a seat that DOES    one line naming who can sell and buy for the company, and "Choose who"
       NEITHER           for a viewer who manages members;
     a PERSONAL account  one sentence while its binding texts are not in force (D11);
     every seat          "Your transfers" — Open · History · Money in one select — each row one
                         control.

   ORDER OF WORK, and it is load-bearing (tests/perimeter/area-gates.test.ts): the gate first;
   the URL only after it; a pre-Wave-2 URL answers 308 to what it meant (`legacyMarketHref`,
   AFTER the gate, so a refused seat's pasted URL is never interpreted); then ONE composed read,
   `marketData`, whose sessions are budgeted per seat (tests/unit/queries/market/
   workspace.test.ts). "Your transfers" reads inside its own keyed <Suspense>; every sheet reads
   through `<MarketSheet>` (W2-L5's dispatcher, `_sheets/`), which this page never edits.

   ≥ md the page fills the screen and the document never scrolls (Shell `fit`); the lists scroll
   inside their regions. Below md the regions stack, the document scrolls, and the header's one
   action docks above the bottom bar (PageHeader `dock`).

   Every number is a <Figure>, <FigureCell>, <Money> or <Stamp>; every state a <StateChip>;
   colour is the theme's; no coloured edge, no underline, no count, no provenance glyph. */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { cookies } from 'next/headers'
import { Suspense, type ReactNode } from 'react'

import { InlineLink } from '@/components/app/inline-link'
import { MarketLayout } from '@/components/app/market-layout'
import { RememberInstrument } from '@/components/app/remember-instrument'
import { GhostTable } from '@/components/app/skeleton'
import { Button } from '@/components/ui/button'
import { Link, permanentRedirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { permits, type Permission } from '@/lib/auth/roles'
import { clock } from '@/lib/clock'
import { listOf } from '@/lib/fmt/list'
import { MARKET_COOKIE } from '@/lib/market-cookie'
import { instrumentBoard } from '@/lib/queries/market-buyer/instruments'
import { asMarketReader } from '@/lib/queries/market-buyer/sql'
import {
  closeSheetHref,
  isLegacyMarketQuery,
  legacyMarketHref,
  legacyNeedsBoard,
  marketData,
  marketSeat,
  stateOf,
  type HeaderFix,
  type MarketData,
  type RawSearch,
} from '@/lib/queries/market/workspace'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { MarketSheet } from './_sheets'
import { MarketFrame, marketGate } from './_components/market-frame'
import { CapacityRegion } from './_regions/capacity'
import { MineRegion } from './_regions/mine'

/** Where a header refusal's one link goes, and the words on it. */
const FIX: Record<HeaderFix, { href: string; ns: 'market-seller' | 'market-common'; key: string }> = {
  tier: { href: settingsHref('company', { sheet: 'verify' }), ns: 'market-seller', key: 'gate.tierAction' },
  finality: { href: settingsHref('agreements', { sheet: 'read', id: 'finality' }), ns: 'market-seller', key: 'gate.finalityAction' },
  payout: { href: settingsHref('payments', { sheet: 'payout' }), ns: 'market-common', key: 'header.fixPayout' },
}

export default async function MarketPage({ params, searchParams }: PageProps<'/[locale]'> & { searchParams: Promise<RawSearch> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const w = await getTranslations('market-common')
  const current = routes.market.root
  const gate = await marketGate({ current })
  if (!gate.ok) {
    return (
      <MarketFrame locale={locale} current={current} title={w('workspace.title')} compact>
        {gate.view}
      </MarketFrame>
    )
  }

  const sp = await searchParams
  const now = clock().iso()
  const today = clock().today()

  /* THE RETIRED DOCUMENTS SHEET (W4, B1-R; w4-settings-front.md §2.2): every signed text is
     Settings › Agreements now. A query is not a `RETIRED` row, so the Market answers the 308
     itself — after the gate, before any read. */
  if (sp.sheet === 'documents') permanentRedirect({ href: settingsHref('agreements'), locale: locale as Locale })

  /* A PRE-WAVE-2 URL answers 308 to what it meant — after the gate, never before it. Only
     `?ticket=request` needs to know which instruments take requests, so only it reads the board. */
  if (isLegacyMarketQuery(sp)) {
    const seat = marketSeat((p: Permission) => permits(gate.tenant, p))
    let requestable: ((i: string) => boolean) | undefined
    if (legacyNeedsBoard(sp)) {
      const board = await asMarketReader((tx) => instrumentBoard(tx, now))
      requestable = (i) => board.some((c) => c.instrument === i && c.priceMode === 'rfq' && c.status === 'open')
    }
    const to = legacyMarketHref(sp, seat, requestable)
    if (to) permanentRedirect({ href: to, locale: locale as Locale })
  }

  const jar = await cookies()
  const d = await marketData(gate.session, gate.tenant, sp, jar.get(MARKET_COOKIE)?.value, now, today)
  const base = stateOf(d.q, d.i)
  const methodHref = `/${locale}${routes.method}`

  /* ── the header: Sell capacity, or why not yet ────────────────────────────────────── */
  const header = d.plan.header
  const aside =
    header?.kind === 'sell' ? (
      <Button asChild>
        <Link href={routes.market.transferNew} data-sell="">
          {w('header.sell')}
        </Link>
      </Button>
    ) : undefined
  let refusal: ReactNode = null
  if (header?.kind === 'refused') {
    const fix = header.fix ? FIX[header.fix] : null
    const f = fix ? await getTranslations(fix.ns) : null
    refusal = (
      <p data-sell-refusal={header.code} className="m-0 text-body text-muted-foreground">
        {w(header.key)}
        {fix && f ? (
          <>
            {' '}
            <InlineLink href={fix.href}>{f(fix.key)}</InlineLink>
          </>
        ) : null}
      </p>
    )
  }
  /* PRICES → (Round 3 · Stage 2, 9 Oct 2026; plan Part 1). A seat with no capacity region — a
     seller, an owner without the buy grant, admin, finops — has no "Price chart →" anywhere it
     works (the dynamic link needs a capacity card, which only a buying seat has). It gets a
     static link to Prices instead: no read, every chart two clicks away. A buying seat keeps its
     own link in the capacity region (`_regions/capacity.tsx`). */
  const prices = d.plan.capacity ? null : (
    <InlineLink href={routes.prices} className="text-body" data-prices-link="">
      {w('header.prices')}
    </InlineLink>
  )
  /* CAPACITIES YOU FOLLOW (Round 3 · Stage 6, 0915). A seat that may sell now (`act.sell`) follows
     instruments from a sheet — "Tell me when this is requested". Round 4 · D7: the link is an item
     of the "⋯" of "Your transfers" (`_regions/mine.tsx`), not a third line in the header. */
  const meta: ReactNode =
    refusal || prices ? (
      <>
        {refusal}
        {prices}
      </>
    ) : undefined

  /* ── one line: who can act, or why a personal account cannot yet ────────────────────── */
  const line = d.plan.personalPending ? (
    <p data-personal-pending="" className="m-0 text-body">
      {w('personalPending')}
    </p>
  ) : d.plan.whoActs ? (
    <WhoActs d={d} org={gate.session.organizationName ?? ''} locale={locale as Locale} />
  ) : null

  /* ── the sheet (W2-L5's dispatcher) ───────────────────────────────────────────────── */
  const closeHref = closeSheetHref(d.q, d.i)
  const sheet =
    d.q.sheet !== null ? (
      <MarketSheet
        kind={d.q.sheet}
        id={d.q.id}
        i={d.i ?? d.q.i}
        step={d.q.step}
        range={d.q.range}
        session={gate.session}
        tenant={gate.tenant}
        locale={locale as Locale}
        closeHref={closeHref}
      />
    ) : null

  return (
    <MarketFrame locale={locale} current={current} title={w('workspace.title')} aside={aside} meta={meta} fit compact dock={aside !== undefined}>
      <MarketLayout
        seat={d.plan.seat}
        capacity={d.plan.capacity ? <CapacityRegion d={d} base={base} methodHref={methodHref} /> : undefined}
        capacityLabel={w('capacity.label')}
        offers={d.plan.capacity?.mode === 'posted' && d.plan.capacity.bookClosed === null && (d.offers?.rows.length ?? 0) > 0}
        line={line}
        mine={
          <Suspense fallback={<GhostTable rows={10} cols={4} toolbar />}>
            <MineRegion q={d.q} base={base} seat={d.seat} follow={d.act.sell} locale={locale as Locale} />
          </Suspense>
        }
        mineLabel={w('views.label')}
      />
      {d.seat.buy && d.i ? <RememberInstrument instrument={d.i} /> : null}
      {sheet}
    </MarketFrame>
  )
}

/** "Helen Vasquez can sell for Northwind. Nobody can buy for it yet." — names, never a role
 *  (R4), joined the language's way (`listOf`); "Choose who →" for a viewer who manages members. */
async function WhoActs({ d, org, locale }: { d: MarketData; org: string; locale: Locale }) {
  const w = await getTranslations('market-common')
  const who = d.plan.whoActs
  if (!who) return null
  const sellers = listOf((d.holders?.sign ?? []).map((h) => h.name), locale)
  const buyers = listOf((d.holders?.buy ?? []).map((h) => h.name), locale)
  return (
    <p data-market-authority={who.key} className="m-0 text-body">
      {w(`whoActs.${who.key}`, { sellers, buyers, org })}
      {who.choose ? (
        <>
          {' '}
          <InlineLink href={settingsHref('people', { sheet: 'authority' })}>{w('whoActs.choose')}</InlineLink>
        </>
      ) : null}
    </p>
  )
}
