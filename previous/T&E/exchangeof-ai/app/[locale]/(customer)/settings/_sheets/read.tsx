/* Agreements › one text — `?section=agreements&sheet=read&id=<kind>` (W4-L2, 26 Sep 2026;
   w4-settings-front.md §2.4, §4.8; DESIGN-DIRECTION X1).

   Replaces /onboarding/acknowledgements and /market/nda. ONE TEXT AT A TIME, read before it is
   signed, never a "sign all": the title with its version, then the legal act as it is everywhere
   (<LegalAct>, the one component the Buy steps and verify mode draw too — rule 5): the full text at
   14/22 with no inner scroll, "Signing as {name}, {role}, for {company}." (J16: a one-person
   company drops the role, a personal account signs for itself), the tick directly before the one
   button, which is never disabled — an unticked press puts "Tick the box to sign." at the tick and
   moves focus there. Signed, the sheet shows the text and "Signed {date} by {name}".

   The texts are read where they are (R27): `onboarding.acknowledgements.kinds.<kind>.{name,body}`
   and `market-buyer.nda.{title,body}` — never moved, never renamed. A personal account reads the
   `bodyPersonal` beside each (`bindingTextKey`, lib/auth/personal-texts.ts; Round 4 · Part 2, Q1):
   the text it signs at `v1-personal`, never the company text under that version.

   WHO SIGNS WHICH TEXT (§4.8): `acknowledgement.sign`, and for a text that gates one side, a seat
   on that side or one that runs the organisation — `maySignOnSide`, the predicate Home's setup
   rows use, so Settings and Home name the same people. The NDA is `nda.accept`. Anyone else reads
   the text, and a seat that runs the organisation reads who can sign it. Under impersonation the
   refusal and its audit row stand where the act would be.

   From Home (`finality`, `mirror_ack`, `nda`, `agreements`; `from=home`), once the text is signed
   the sheet sends the reader back to Home with the row's `done`. The helpers below are shared with
   the Agreements section, so the list and the sheet cannot disagree about a text. */
import { getTranslations } from 'next-intl/server'

import { LegalAct, signingAsLine } from '@/components/app/legal-act'
import { RouteSheet } from '@/components/app/route-sheet'
import { ACKNOWLEDGEMENT_NOTICES, acknowledgementVersionFor } from '@/components/auth/acknowledgement-versions'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { SignAcknowledgementForm } from '@/components/auth/onboarding-forms'
import { NdaForm } from '@/components/market/nda-form'
import { commonLabels, returnHomeHref, type SettingsSectionProps } from '@/components/settings/section-kit'
import { ACKNOWLEDGEMENT_KIND, type AcknowledgementKind } from '@/domain/enums'
import { redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { ndaVersionFor } from '@/lib/actions/market-buyer/constants'
import { bindingTextKey, isBindingTextKey } from '@/lib/auth/personal-texts'
import { GRANT_PERMS, PERMS, type Permission } from '@/lib/auth/roles'
import type { TenantContext } from '@/lib/auth/session'
import { date } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { log } from '@/lib/log'
import { asBuyerTenant, raw, rows, toIso } from '@/lib/queries/market-buyer/sql'
import { acknowledgementsOf, seatsOf, type SeatRow } from '@/lib/queries/auth/tenant'
import { READ_SETUP_KEY, maySignOnSide, settingsHref, type SignSide } from '@/lib/settings/sections'

/* ── the texts, shared with the Agreements section ───────────────────────────────────────── */

/** The two texts Home's "agreements" row waits for (lib/queries/work.ts `setupRows`). */
const EVERY_ORGANISATION_SIGNS = ['telemetry_licence', 'marketing_constraints'] as const

/** A signable text: one of the organisation's acknowledgements, or the NDA. */
export type AgreementKind = AcknowledgementKind | 'nda'

type Notice = (typeof ACKNOWLEDGEMENT_NOTICES)[number]

/** The side a text gates (the seller's finality, the buyer's pledge and NDA), or none. */
export function sideOf(kind: AgreementKind): SignSide {
  if (kind === 'finality') return 'sell'
  if (kind === 'mirror_intermediation_ban' || kind === 'nda') return 'buy'
  return null
}

/** The "Needed before …" words of an unsigned text (§4.8), a `settings.agreements.*` key. */
export function neededKey(kind: AgreementKind): string {
  if (kind === 'finality') return 'agreements.neededSell'
  if (kind === 'mirror_intermediation_ban') return 'agreements.neededBuy'
  if (kind === 'nda') return 'agreements.neededTotal'
  if (kind === 'contributor_code') return 'agreements.neededContribute'
  return 'agreements.notSigned'
}

/** The texts this organisation is offered, in order: every acknowledgement (the contributor code
 *  only at T3, 08 §2.1), then the NDA for a seat that may accept it. Notices are not texts. */
export function offeredTexts(tenant: Pick<TenantContext, 'kybTier'>, can: (p: Permission) => boolean): AgreementKind[] {
  const acks = ACKNOWLEDGEMENT_KIND.filter((k) => !(ACKNOWLEDGEMENT_NOTICES as readonly string[]).includes(k)).filter((k) => k !== 'contributor_code' || tenant.kybTier === 'T3') as AcknowledgementKind[]
  return can('nda.accept') ? [...acks, 'nda'] : acks
}

/** True when this seat may sign `kind` (the verb, and for a sided text, the side). */
export function maySign(kind: AgreementKind, can: (p: Permission) => boolean): boolean {
  if (kind === 'nda') return can('nda.accept')
  return can('acknowledgement.sign') && maySignOnSide(can, sideOf(kind))
}

/** The version a text is signed at, for this account's kind. */
export function versionOf(kind: AgreementKind, tenant: Pick<TenantContext, 'accountKind'>): string {
  return kind === 'nda' ? ndaVersionFor(tenant.accountKind) : acknowledgementVersionFor(kind, tenant.accountKind)
}

export type Signature = { at: string; by: string | null }

/** Who signed which text, at its current version — the acknowledgements, and the NDA acceptance
 *  (read in the buyer's own session).
 *
 *  A DOCUMENTED DEGRADE (debt register #37, Round 4 · Part 2): an NDA acceptance that cannot be
 *  read reads as NOT accepted — the safe side, since the sheet then offers the text to sign again
 *  and the market's own guard reads the acceptance for itself — and never silently: the failure is
 *  logged with its error (`settings.read.nda_unread`). */
export async function signaturesOf(tenant: TenantContext, withNda: boolean): Promise<Map<AgreementKind, Signature>> {
  const out = new Map<AgreementKind, Signature>()
  for (const a of await acknowledgementsOf(tenant.tenantId)) {
    if (a.version === acknowledgementVersionFor(a.kind, tenant.accountKind)) out.set(a.kind, { at: a.signedAt, by: a.signedBy })
  }
  if (withNda) {
    const nda = await asBuyerTenant(tenant, (tx) =>
      rows<{ accepted_at: Date | string; accepted_by: string | null }>(
        tx,
        raw`select accepted_at, accepted_by from market.buyer_nda_acceptance where tenant_id = ${tenant.tenantId}::uuid and version = ${ndaVersionFor(tenant.accountKind)} order by accepted_at limit 1`,
      ),
    ).catch((e: unknown) => {
      log.warn('settings.read.nda_unread', { tenantId: tenant.tenantId, error: e })
      return []
    })
    const row = nda[0]
    const at = row ? toIso(row.accepted_at) : null
    if (row && at) out.set('nda', { at, by: row.accepted_by })
  }
  return out
}

/** The names of the people who may sign `kind` — by role, and an owner always (they run the
 *  organisation). Names only, never an address or a role word (answer 5, R4). */
export function signersOf(kind: AgreementKind, seats: readonly Pick<SeatRow, 'name' | 'role' | 'grants'>[]): string[] {
  const holds = (seat: (typeof seats)[number]) => (p: Permission) => PERMS[seat.role].includes(p) || seat.grants.some((g) => GRANT_PERMS[g.authority].includes(p))
  return seats.filter((seat) => maySign(kind, holds(seat))).map((seat) => seat.name)
}

/** A text's name and body, where the text lives (R27) — the body this account signs: the
 *  personal version for a personal account (`bindingTextKey`), the company text otherwise. A
 *  notice, or a kind with no personal version, has one body for everyone. */
export async function textOf(kind: AgreementKind | Notice, locale: Locale, tenant: Pick<TenantContext, 'accountKind'>): Promise<{ name: string; body: string }> {
  if (kind === 'nda') {
    const [b, root] = await Promise.all([getTranslations({ locale, namespace: 'market-buyer' }), getTranslations({ locale })])
    return { name: b('nda.title'), body: root(bindingTextKey('market-buyer.nda.body', tenant)) }
  }
  const [o, root] = await Promise.all([getTranslations({ locale, namespace: 'onboarding' }), getTranslations({ locale })])
  const companyKey = `onboarding.acknowledgements.kinds.${kind}.body`
  const body = isBindingTextKey(companyKey) ? root(bindingTextKey(companyKey, tenant)) : o(`acknowledgements.kinds.${kind}.body`)
  return { name: o(`acknowledgements.kinds.${kind}.name`), body }
}

/* ── the sheet ─────────────────────────────────────────────────────────────────────────── */

export async function ReadSheet({ locale, session, tenant, can, reads, query, id }: SettingsSectionProps & { id: string }) {
  const [s, b, o, c, adm, labels] = await Promise.all([
    getTranslations({ locale, namespace: 'settings' }),
    getTranslations({ locale, namespace: 'market-buyer' }),
    getTranslations({ locale, namespace: 'onboarding' }),
    getTranslations({ locale, namespace: 'common' }),
    getTranslations({ locale, namespace: 'admin' }),
    commonLabels(locale),
  ])
  const closeHref = settingsHref('agreements')
  // Which texts exist is a READ question: an ops_admin acting as a buyer reads the NDA, and meets
  // the impersonation refusal where the act would be.
  const offered = offeredTexts(tenant, reads ?? can)
  const kind = offered.find((k) => k === id) ?? null

  if (!kind) {
    return (
      <RouteSheet kind="read" id={id} closeHref={closeHref} title={s('sections.agreements')} description={s('sections.agreements')} descriptionHidden closeLabel={labels.close}>
        <div data-template="document" data-settings-sheet="read">
          <p className="m-0 text-body" data-text-gone="">
            {adm('shared.refused.not_found')}
          </p>
        </div>
      </RouteSheet>
    )
  }

  const [signatures, seats, text] = await Promise.all([
    signaturesOf(tenant, kind === 'nda'),
    seatsOf(tenant.tenantId, { emails: 'own', viewerId: session.userId }),
    textOf(kind, locale, tenant),
  ])
  const signed = signatures.get(kind) ?? null
  /* From Home: back once the row this text belongs to is done. The "agreements" row is the two
     texts every organisation signs (lib/queries/work.ts), so it waits for both. */
  const home = returnHomeHref('agreements', query)
  const rowDone = READ_SETUP_KEY[kind] === 'agreements' ? EVERY_ORGANISATION_SIGNS.every((k) => signatures.has(k)) : signed !== null
  if (home && rowDone) redirect({ href: home, locale })

  const version = versionOf(kind, tenant)
  const may = maySign(kind, can)
  const refused = signed
    ? null
    : await impersonationRefusal({
        session,
        can,
        permission: kind === 'nda' ? 'nda.accept' : 'acknowledgement.sign',
        action: kind === 'nda' ? 'market_buyer.nda.accept' : 'onboarding.acknowledgement.sign',
        resource: settingsHref('agreements', { sheet: 'read', id: kind }),
        labels: labels.refusal,
      })
  const names = new Map(seats.map((x) => [x.userId, x.name]))
  const signer = signed?.by ? (names.get(signed.by) ?? null) : null
  const signedLine = signed ? (signer ? s('agreements.signedBy', { date: date(signed.at), name: signer }) : s('agreements.signedOn', { date: date(signed.at) })) : null
  const signers = !signed && !may && can('settings.members.write') ? signersOf(kind, seats) : []

  const act = { tick: b('buy.act.tick'), tickFirst: c('sign.tickFirst') }
  const personal = tenant.accountKind === 'personal'
  const signLabel = personal ? b('buy.step.signSelf') : b('buy.step.sign', { company: session.organizationName ?? '' })

  return (
    <RouteSheet kind="read" id={kind} closeHref={closeHref} title={
        <>
          {text.name} · <span translate="no">{version}</span>
        </>
      } description={text.name} descriptionHidden closeLabel={labels.close}>
      <div data-template="document" data-settings-sheet="read" data-text={kind} className="flex flex-col gap-4">
        {signed || (!may && !refused) ? (
          /* The text to read, and who signed it — or who can. */
          <article className="flex flex-col gap-3" data-legal-text={kind}>
            <p className="m-0 max-w-[68ch] text-body">{text.body}</p>
            {signedLine ? (
              <p className="m-0 text-footnote text-muted-foreground" data-signed-line="">
                {signedLine}
              </p>
            ) : signers.length > 0 ? (
              <p className="m-0 text-footnote text-muted-foreground" data-signers-line="">
                {s('agreements.signers', { names: listOf(signers, locale, 'disjunction') })}
              </p>
            ) : null}
          </article>
        ) : refused ? (
          <>
            <p className="m-0 max-w-[68ch] text-body">{text.body}</p>
            {refused}
          </>
        ) : (
          <LegalAct act={kind} title={text.name} body={text.body} signingAs={await signingAsLine(session, tenant)}>
            {kind === 'nda' ? (
              <NdaForm
                variant="act"
                act={act}
                label={b('nda.accept')}
                pendingLabel={b('nda.accepting')}
                accepted={b('nda.acceptedNow')}
                fallback={b('fallback')}
                refusalLabels={labels.refusal}
                refusalRule={{ permission_denied: b('refusals.permission_denied'), impersonation_refused: b('refusals.impersonation_refused'), personal_texts_pending: b('refusals.personal_texts_pending') }}
              />
            ) : (
              <SignAcknowledgementForm
                locale={locale}
                kind={kind}
                signed={false}
                variant="act"
                submitVariant="default"
                onDone="refresh"
                act={act}
                signedNode={<p role="status" className="m-0 text-footnote">{b('buy.signed')}</p>}
                labels={{ submit: signLabel, submitting: o('shell.submitting'), fallback: o('shell.failed'), refusal: labels.refusal }}
              />
            )}
          </LegalAct>
        )}
      </div>
    </RouteSheet>
  )
}
