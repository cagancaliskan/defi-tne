/* What the Sell screen shares (W2-L4; BUILD-SPEC §3.4; one screen since Round 3 · Stage 4): the
   context the page hands the screen, the signing-as line the legal act ends with (J16,
   AM-W2-10), the banner sentences, and the checklist rows in words.

   Server-only helpers; the screen is a server component and the form it draws is the client
   half (components/market/sell-flow.tsx). */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import type { ChecklistRow } from '@/components/app/checklist'
import { FigureCell } from '@/components/figure/figure-cell'
import type { BannerLabels } from '@/components/market/listing-wizard'
import type { Locale } from '@/i18n/routing'
import { MIN_REMAINING_DAYS, type CheckRow, type CheckState, type SellerStanding } from '@/lib/actions/market-seller/rules'
import { can } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { count } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { obs, quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import type { SellPreview } from '@/lib/queries/market-seller/sell'
import { namesWhoCan } from '@/lib/queries/market-seller/sell'
import type { TermsCheckView } from '@/lib/queries/register/terms-check'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { accountKindOf, endWithOneStop, signingAsKey, variant } from '@/lib/ui/audience'
import { providerLabel } from '@/lib/ui/labels'
import { bannerLabels } from '../../../_components/labels'

export type SellContext = {
  locale: Locale
  methodHref: string
  session: AppSession
  tenant: TenantContext
  preview: SellPreview
  standing: SellerStanding
  /** The business clock's instant, for an observation read at render (a preview). */
  now: string
}

/** The shape next-intl's translator has when the key is built at runtime. */
type T = { (key: string, values?: Record<string, string | number>): string; rich: (key: string, values: Record<string, unknown>) => ReactNode; has: (key: string) => boolean }

export async function sellTranslators(): Promise<{ t: T; root: T }> {
  const t = (await getTranslations('market-seller')) as unknown as T
  const root = (await getTranslations()) as unknown as T
  return { t, root }
}

/** "Signing as Ayşe Demir, Signing officer, for Northwind." — the team, the one-person company
 *  ("Signing as Ayşe Demir, for Demir Yazılım.") and the personal account ("…, for yourself."). */
export async function signingAsLine(session: AppSession, tenant: TenantContext): Promise<string> {
  const { root } = await sellTranslators()
  const roleKey = `admin.roleName.${tenant.role}`
  return endWithOneStop(
    root(signingAsKey(tenant), {
      name: session.name,
      role: root.has(roleKey) ? root(roleKey) : tenant.role,
      org: session.organizationName ?? '',
    }),
  )
}

/** The seller banner's sentences, plus Sell's own ok codes. */
export async function sellBanner(): Promise<BannerLabels> {
  const { t } = await sellTranslators()
  const b = await bannerLabels()
  return {
    ...b,
    messages: {
      ...b.messages,
      low_price_hold: t('codes.low_price_hold'),
      price_checked: t('codes.price_checked'),
      held_for_desk: t('codes.held_for_desk'),
      offer_waiting: t('codes.offer_waiting'),
      draft_discarded: t('codes.draft_discarded'),
    },
  }
}

/** A quantity of instrument units, drawn plain (a <FigureCell> — its facts ride in `title`). */
export function Quantity({ value, unit, observedAt, where }: { value: string; unit: string; observedAt: string; where: string }) {
  const u = quantityUnit(unit)
  const d = quantityDecimals(unit)
  return (
    <>
      <FigureCell o={obs(value, { unit: u, decimals: d, observedAt, sourceKind: 'derived', quality: 'measured', method: '#market' })} column={{ unit: u, decimals: d }} where={where} />
      {u === 'count' ? ` ${unit}` : null}
    </>
  )
}

/* ── the checklist rows, in words ────────────────────────────────────────────────────── */

/** Who fixes each row, and where. A row not named here is fixed by nobody on the page (a
 *  suspension, a class the provider refused, time). */
const FIX: Partial<Record<CheckRow, { permission: Permission; href: (commitmentId: string | null) => string; labelKey: string }>> = {
  seller_tier: { permission: 'settings.org.write', href: () => settingsHref('company', { sheet: 'verify' }), labelKey: 'sell.checks.row.seller_tier.fix' },
  finality: { permission: 'acknowledgement.sign', href: () => settingsHref('agreements', { sheet: 'read', id: 'finality' }), labelKey: 'sell.checks.row.finality.fix' },
  payout: { permission: 'settings.payout.write', href: () => settingsHref('payments', { sheet: 'payout' }), labelKey: 'sell.checks.row.payout.fix' },
  committed_rate: { permission: 'register.commitment.write', href: (id) => (id ? routes.register.commitment(id) : routes.register.commitments), labelKey: 'sell.checks.row.verified.fix' },
}

/** The refusal code each row stands for (the inverse of CHECK_ROW_OF, for `data-code`). */
const CODE_OF: Record<CheckRow, string> = {
  seller_tier: 'tier_required',
  finality: 'finality_ack_missing',
  payout: 'no_trusted_payout_account',
  not_suspended: 'seller_suspended',
  not_promotional: 'promotional',
  instrument: 'instrument_unmapped',
  verified: 'unverified_commitment',
  evidenced: 'commitment_unevidenced',
  term_left: 'under_120_days',
  transferable: 'class_refused_in_writing',
  consent_person: 'authority_unknown',
  committed_rate: 'committed_rate_missing',
  ownership: 'attestation_failed',
  corridor: 'corridor_empty',
}

/** Every checklist row as the page draws it: the sentence, and for an unmet row the remedy
 *  (when this reader can act) or who can. `termsCheck` is the terms-check view of the chosen
 *  commitment (W2-L6; J24): while our check is open, an out-of-range rate says we are checking.
 *
 *  Since plan 3a (9 Oct 2026) `commitmentChecks` emits `verified` only for sell terms not entered
 *  (`termsPending`) and never emits `evidenced`: neither the second person nor the Order Form
 *  stops a sale, so those rows have no other wording here (CODE_OF still names every row). */
export async function checklistRows(ctx: SellContext, rows: CheckState[], termsCheck: TermsCheckView | undefined): Promise<ChecklistRow[]> {
  const { t, root } = await sellTranslators()
  const personal = accountKindOf(ctx.tenant) === 'personal'
  const c = ctx.preview.commitment
  const names = new Map<Permission, string[]>()
  const whoCan = async (p: Permission) => {
    if (!names.has(p)) names.set(p, await namesWhoCan(ctx.tenant.tenantId, p))
    return names.get(p) ?? []
  }
  const who = (list: string[]) => (list.length ? t('sell.checks.whoActs', { names: listOf(list, ctx.locale) }) : undefined)

  const out: ChecklistRow[] = []
  for (const r of rows) {
    const base = `sell.checks.row.${r.row}`
    const state = r.met ? 'met' : r.detail === 'ended' ? 'ended' : r.detail === 'none' ? 'none' : r.detail === 'noReference' ? 'noReference' : 'unmet'
    const key = r.row === 'seller_tier' || r.row === 'payout' ? variant(`${base}.${state}`, { personal, canFix: false, ns: 'market-seller' }) : `${base}.${state}`
    let sentence: ReactNode
    if (r.row === 'term_left') sentence = t(key, { days: count(MIN_REMAINING_DAYS) })
    else if (r.row === 'consent_person') sentence = t(key, { provider: c ? providerLabel(root, c.provider) : '' })
    else if (r.row === 'ownership') sentence = t.rich(key, { cap: () => (ctx.preview.cap && c ? <Quantity value={ctx.preview.cap} unit={ctx.preview.rule?.unit ?? ''} observedAt={ctx.preview.capAt ?? ctx.now} where="sell:what:cap" /> : null) })
    else sentence = t(key)

    const row: ChecklistRow = { key: r.row, sentence, met: r.met, code: r.met ? undefined : CODE_OF[r.row] }

    /* Plan 3a (9 Oct 2026): the automatic check that replaced the second person. A committed rate
       far from the list rate is not a typo the seller fixes here: the remedy is "Ask us to check",
       asked from the commitment's page (lib/actions/register/terms-check.ts). */
    if (r.row === 'committed_rate' && !r.met && r.detail === 'outOfRange') {
      row.code = 'committed_rate_out_of_range'
      if (termsCheck?.state === 'open') {
        row.sentence = t('sell.checks.row.verifiedByUs.waiting')
        out.push(row)
        continue
      }
      row.sentence = t('sell.checks.row.committed_rate.outOfRange')
      if (c) {
        /* 0209 (Round 3 · Stage 5 lane D): the ask is the one place the Order Form is required —
           the rate is checked against it — so without one the remedy is the upload (the edit page
           holds the drop), in the ask's own words; the ask itself refuses `order_form_required`. */
        const needsOrderForm = c.sourceDocumentId === null
        if (needsOrderForm) row.sentence = t('sell.checks.row.verifiedByUs.orderForm')
        if (can(ctx.session, 'register.commitment.write')) {
          row.remedy = needsOrderForm
            ? { label: t('sell.checks.row.verifiedByUs.upload'), href: routes.register.commitmentEdit(c.id) }
            : { label: t('sell.checks.row.verifiedByUs.fix'), href: routes.register.commitment(c.id) }
        } else row.whoActs = who(await whoCan('register.commitment.write'))
      }
      out.push(row)
      continue
    }

    /* F5 (W3, B1-R; w3-register.md §6.2): a commitment whose terms are not all entered cannot be
       verified yet, so the row says so, and its remedy is the term flow — the edit page opens on
       the first term not entered — never a verification that would be refused. */
    if (r.row === 'verified' && !r.met && r.detail === 'termsPending') {
      row.sentence = t('sell.checks.row.verified.termsPending')
      row.code = 'terms_not_entered'
      if (c) {
        if (can(ctx.session, 'register.commitment.write')) row.remedy = { label: t('sell.checks.fix.finishTerms'), href: routes.register.commitmentEdit(c.id) }
        else row.whoActs = who(await whoCan('register.commitment.write'))
      }
      out.push(row)
      continue
    }

    const fix = FIX[r.row]
    if (!r.met && fix) {
      if (can(ctx.session, fix.permission)) {
        const labelKey = r.row === 'seller_tier' ? variant(fix.labelKey, { personal, canFix: false, ns: 'market-seller' }) : fix.labelKey
        row.remedy = { label: t(labelKey), href: fix.href(c?.id ?? null) }
      } else {
        row.whoActs = who(await whoCan(fix.permission))
      }
    }
    out.push(row)
  }
  return out
}
