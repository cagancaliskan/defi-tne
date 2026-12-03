/* Settings › Agreements (W4-L2, 26 Sep 2026; w4-settings-front.md §4.8; DESIGN-DIRECTION X1).

   Replaces /onboarding/acknowledgements, /market/nda and the Market's documents sheet. One row per
   versioned text this organisation is offered — the offered set exactly as before (the contributor
   code only at T3; the imbalance terms included; the version for this account's kind), plus the
   NDA for a seat that may accept it — each named by the text's own name (C3's legal labels keep
   their words until counsel answers):

     Own-use pledge      v1 · Needed before buying                              [Read and sign]
     Telemetry licence   v1 · Signed 26 Feb 2026 by Ruth Adeyemi                         [Read]

   [Read and sign] only for a seat that may sign that text on its side (`maySign`, the predicate
   Home's setup rows use); everyone else [Read]. A seat that runs the organisation and cannot sign
   an unsigned text reads who can. "by {name}" is the signer's name from the organisation's own
   seats; a signer who has left is shown without "by" — never a raw id.

   Then two folds: "Conditions of every text" (the sanction ladder and the audit right, which are
   conditions of the terms rather than texts of their own — a term nobody was shown is a term
   nobody agreed to), and "All signed documents" (<SignedDocuments>, moved from the Market).

   A personal account while its texts are pending has no Agreements section at all (D11); the page
   never renders this for one. Every row action is `outline sm`; the section has no filled button. */
import { getTranslations } from 'next-intl/server'

import { Fold } from '@/components/app/fold'
import { ACKNOWLEDGEMENT_NOTICES } from '@/components/auth/acknowledgement-versions'
import { SheetButton, type SettingsSectionProps } from '@/components/settings/section-kit'
import { SettingsGroup, SettingsRow } from '@/components/settings/settings-row'
import { SignedDocuments } from '@/components/settings/signed-documents'
import { count, date } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { seatsOf } from '@/lib/queries/auth/tenant'
import { inboxOf } from '@/lib/queries/market-seller/documents'
import { isSheetOf, mayReadSection, settingsHref } from '@/lib/settings/sections'
import { ReadSheet, maySign, neededKey, offeredTexts, signaturesOf, signersOf, textOf, versionOf } from '../_sheets/read'

export async function AgreementsSection(p: SettingsSectionProps) {
  const { locale, session, tenant, can, audience, query } = p
  const reads = p.reads ?? can
  // The backstop read rule, asked before the first query (tests/perimeter/settings-shape.test.ts);
  // a personal account has no Agreements while its texts are pending (D11).
  if (!mayReadSection(reads, 'agreements') || (audience.personal && audience.textsPending)) return null
  const [s, c] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'common' })])
  const offered = offeredTexts(tenant, reads)
  const [signatures, seats, documents, texts, notices] = await Promise.all([
    signaturesOf(tenant, offered.includes('nda')),
    seatsOf(tenant.tenantId, { emails: 'own', viewerId: session.userId }),
    inboxOf(tenant),
    Promise.all(offered.map((k) => textOf(k, locale, tenant))),
    Promise.all(ACKNOWLEDGEMENT_NOTICES.map((k) => textOf(k, locale, tenant))),
  ])
  const names = new Map(seats.map((x) => [x.userId, x.name]))
  const runs = can('settings.members.write')

  const sheet = isSheetOf('agreements', query.sheet) ? query.sheet : null
  // Home's "Sign the agreements" row lands here (`from=home`); each text it opens carries it on.
  const from = query.from === 'home' ? 'home' : undefined

  return (
    <div data-settings-section="agreements">
      <SettingsGroup name="texts">
      {offered.map((kind, i) => {
        const signed = signatures.get(kind) ?? null
        const version = versionOf(kind, tenant)
        const signer = signed?.by ? (names.get(signed.by) ?? null) : null
        const state = signed ? (signer ? s('agreements.signedBy', { date: date(signed.at), name: signer }) : s('agreements.signedOn', { date: date(signed.at) })) : s(neededKey(kind))
        const may = maySign(kind, can)
        const signers = !signed && !may && runs ? signersOf(kind, seats) : []
        const href = settingsHref('agreements', { sheet: 'read', id: kind, from })
        return (
          <SettingsRow
            key={kind}
            name={`text:${kind}`}
            label={texts[i].name}
            value={
              <>
                <span translate="no">{version}</span> · {state}
              </>
            }
            detail={signers.length > 0 ? s('agreements.signers', { names: listOf(signers, locale, 'disjunction') }) : undefined}
            action={<SheetButton href={href}>{!signed && may ? c('work.action.readAndSign') : s('agreements.read')}</SheetButton>}
          />
        )
      })}
      </SettingsGroup>

      <div className="mt-4 flex flex-col gap-3 border-t border-border pt-3">
        <Fold name="conditions" summary={s('agreements.conditions')}>
          <div className="flex flex-col gap-3" data-notices="">
            {notices.map((n, i) => (
              <section key={ACKNOWLEDGEMENT_NOTICES[i]} data-notice={ACKNOWLEDGEMENT_NOTICES[i]}>
                <h3 className="mb-1">{n.name}</h3>
                <p className="m-0 max-w-[68ch] text-body text-muted-foreground">{n.body}</p>
              </section>
            ))}
          </div>
        </Fold>
        <Fold name="documents" summary={s('agreements.documents')} hint={documents.length > 0 ? s('agreements.documentsHint', { n: count(documents.length) }) : undefined}>
          <SignedDocuments rows={documents} maySign={can('signature.sign')} locale={locale} />
        </Fold>
      </div>
      {sheet === 'read' && query.id ? <ReadSheet {...p} id={query.id} /> : null}
    </div>
  )
}
