/* /market/transfers/new — Sell capacity, in ONE screen (Round 3 · Stage 4, plan 3b; founder,
   9 Oct 2026; before it W2-L4's three screens, BUILD-SPEC §3.4, R1, R2, R19). The URL is kept
   (R2); /market/listings/new answers 308 here.

     ?commitment=<id>     the Sell screen for a new offer (+ `book` for a TR seller)
     ?listing=<id>        a draft still at `intake` resumes on the same screen (its units, its
                          declaration and a screened price are fixed); an offer past the form —
                          held for the desk, waiting for compliance, on its way, on the market or
                          ended — reads where it stands. A legacy `?step=` is ignored.
     neither              the picker; exactly one sellable commitment opens on it
     ?pick=1              the picker always — the Sell screen's "Change →" (the transfer walk Z8,
                          10 Oct 2026: it looped back to the one commitment); with
                          `?commitment=<id>` that commitment is the one preselected

   The picker offers EVERY commitment that can be sold now and, to a seat that enters terms,
   every one refused only for a missing sell term (`askOnSell`: Sell asks the committed rate and
   the model lock itself) — newest first, so the commitment just saved is on top.

   Who reaches the form: a signed-in customer seat through the market's area gate (no tier gate
   — the tier is a checklist row with its remedy); a personal account while its texts are pending
   reads one sentence (D11); a seat that cannot sell reads who can (names, never a role; R4).
   Everything else is the screen (./_screens/sell.tsx). */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { Refusal } from '@/components/app/refusal'
import { redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { isMarketSellerRefusalCode, marketRefusalRule } from '@/lib/actions/market-seller/refusals'
import { can } from '@/lib/auth/access'
import { personalTextsSignable } from '@/lib/auth/personal-texts'
import { clock } from '@/lib/clock'
import { listOf } from '@/lib/fmt/list'
import { authorityHoldersOf } from '@/lib/queries/auth/authority'
import { sellPreview } from '@/lib/queries/market-seller/sell'
import { sellableCommitments, type SellableCommitment } from '@/lib/queries/market-seller/sellable'
import { asSeller } from '@/lib/queries/market-seller/sql'
import { sellerStanding } from '@/lib/queries/market-seller/standing'
import { termsCheckView } from '@/lib/queries/register/terms-check'
import { routes, withQuery } from '@/lib/routes'
import { MarketFrame, marketGate } from '../../_components/market-frame'
import { OfferStatus, SellScreen, WhatPicker } from './_screens/sell'

type Search = { listing?: string; commitment?: string; book?: string; pick?: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CURRENT = routes.market.transferNew

export default async function SellPage({ params, searchParams }: PageProps<'/[locale]'> & { searchParams: Promise<Search> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const sp = await searchParams
  const t = await getTranslations('market-seller')
  const c = await getTranslations('common')
  const title = t('sell.title')
  const frame = (children: ReactNode) => (
    <MarketFrame locale={locale} current={CURRENT} title={title}>
      {children}
    </MarketFrame>
  )
  const flow = (screen: string, body: ReactNode) =>
    frame(
      <div data-template="flow" data-sell-screen={screen} data-testid={`sell-screen-${screen}`}>
        {body}
      </div>,
    )

  const gate = await marketGate({ current: CURRENT })
  if (!gate.ok) return frame(gate.view)
  const { session, tenant } = gate
  const company = session.organizationName ?? ''

  // D11 (R32): a personal account's own texts are not in force yet — one sentence, no form.
  if (!personalTextsSignable(tenant)) {
    const mc = await getTranslations('market-common')
    return frame(
      <div data-personal-pending>
        <EmptyState sentence={mc('personalPending')} action={{ label: t('sell.backToMarket'), href: routes.market.root }} />
      </div>,
    )
  }

  // R4: a seat that cannot sell reads WHO can — names, never a role.
  if (!can(session, 'listing.create')) {
    const holders = (await authorityHoldersOf(tenant.tenantId)).sign.map((h) => h.name)
    const sentence = holders.length ? t('sell.onlySigners', { names: listOf(holders, locale as Locale), company }) : t('sell.nobodySells', { company })
    return frame(
      <div data-sell-refused>
        <EmptyState sentence={sentence} action={{ label: t('sell.backToMarket'), href: routes.market.root }} />
      </div>,
    )
  }

  const today = clock().today()
  const now = clock().iso()
  const listingId = sp.listing && UUID.test(sp.listing) ? sp.listing : undefined
  const pick = !listingId && sp.pick === '1'
  const asked = sp.commitment && UUID.test(sp.commitment) ? sp.commitment : undefined
  const commitmentId = !listingId && !pick ? asked : undefined
  const book = sp.book === 'try_domestic' || sp.book === 'usd_cross_border' ? sp.book : null
  const methodHref = `/${locale}${routes.method}`

  /* ── no commitment chosen: the picker ──────────────────────────────────────────── */
  if (!listingId && !commitmentId) {
    const all = await sellableCommitments(tenant, today)
    // A commitment refused only for a missing sell term is sellable: Sell asks the committed rate
    // and the model lock itself, from a seat that edits commitments (`sellAction` saves them first).
    const writesTerms = can(session, 'register.commitment.write')
    const offered = (x: SellableCommitment) => x.refusal === null || (writesTerms && x.askOnSell)
    const newestFirst = (a: SellableCommitment, b: SellableCommitment) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)
    const sellable = all.filter(offered).sort(newestFirst)
    const unsellable = all.filter((x) => !offered(x))
    if (!pick && sellable.length === 1) redirect({ href: withQuery(CURRENT, { commitment: sellable[0].commitmentId }), locale: locale as Locale })
    const chosen = asked && sellable.some((x) => x.commitmentId === asked) ? asked : undefined
    return flow('pick', <WhatPicker sellable={sellable} unsellable={unsellable} chosen={chosen} />)
  }

  const standing = await sellerStanding(tenant)
  const preview = await asSeller(tenant, (tx) => sellPreview(tx, { commitmentId, listingId, book, today }))
  const notFound = <EmptyState sentence={t('sell.draftNotFound')} action={{ label: t('sell.startOver'), href: CURRENT }} />
  if ((listingId && !preview.draft) || (commitmentId && !preview.commitment)) return frame(notFound)

  const ctx = { locale: locale as Locale, methodHref, session, tenant, preview, standing, now }

  /* ── an offer that ended: say why ───────────────────────────────────────────────── */
  const draft = preview.draft
  if (draft && (draft.state === 'rejected' || draft.state === 'withdrawn' || draft.state === 'expired')) {
    const reason = draft.exitReason
    return frame(
      <div className="flex flex-col gap-4" data-testid="draft-left-intake" data-state={draft.state}>
        {draft.state === 'rejected' ? <p className="m-0">{t('sell.what.ended')}</p> : null}
        {draft.state === 'rejected' && reason ? (
          <Refusal
            code={reason}
            rule={isMarketSellerRefusalCode(reason) ? marketRefusalRule(reason) : reason}
            message={isMarketSellerRefusalCode(reason) ? t(`refusals.${reason}`) : t('codes.fallback')}
            labels={{ label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }}
          />
        ) : null}
        <p className="m-0">
          <InlineLink href={routes.market.sheet('transfer', draft.id)} data-testid="open-listing">
            {t('sell.openOffer')}
          </InlineLink>
        </p>
      </div>,
    )
  }

  /* ── an offer past the form: where it stands ──────────────────────────────────────
     Signed and moving (or on the market), or signed and parked at `intake` for the desk's
     ownership check. A draft at `intake` that is not desk-held resumes on the form — a second
     press continues where the first stopped. */
  const deskHeld = draft?.state === 'intake' && preview.offerSignedAt !== null && preview.facts?.attestation === 'needs_probe_receipt'
  if (draft && (draft.state !== 'intake' || deskHeld)) return flow('status', <OfferStatus ctx={ctx} />)

  const cm = preview.commitment
  const termsCheck = !draft && cm ? (await termsCheckView(tenant.tenantId, [cm.id])).get(cm.id) : undefined
  return flow('sell', <SellScreen ctx={ctx} book={book} termsCheck={termsCheck} />)
}
