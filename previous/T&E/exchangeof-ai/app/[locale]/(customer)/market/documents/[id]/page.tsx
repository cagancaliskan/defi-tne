/* /market/documents/[id] — one signed document, opened (W2-L5; BUILD-SPEC §3.5 "Document page";
   DESIGN-DIRECTION T6 "The document page", AM-W2-15).

   One column of at most 960px, text at most 68ch, in the reading order of a record:
     1. the title is the DOCUMENT'S NAME ("Transfer terms (seller)"), not the word "Document",
        and under it who signs it and who has;
     2. one line: "Unchanged: it matches its fingerprint." — or "Changed since it was filed."
        The two fingerprints themselves (the recorded sha256 and the one recomputed now over the
        stored bytes) sit in a closed "Fingerprint" fold; their test ids are kept;
     3. the bytes, as text (every document this app writes is canonical JSON), at 14/22 sans —
        ONLY when they still hash to the record (SECURITY-R1 SEC-063). Bytes that do not are not
        evidence (critic C28), so they are not shown as if they were: the refusal says so;
     4. when the envelope over this document waits on the reader, the reader holds
        `signature.sign` AND the bytes match, the one filled button — after the bytes, so it is
        pressed once they have been read. `countersignAction` hashes the bytes again at the
        click and refuses `document_changed` if they moved in between (AM-W2-15);
     5. a closed "Signatures" fold: each person named on the envelope and whether they signed.

   The back link goes to Settings › Agreements (B1-R retired the Market's documents sheet),
   the list this page belongs to. A malformed, unknown or foreign id reads one sentence. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { Refusal } from '@/components/app/refusal'
import { Stamp } from '@/components/figure/stamp'
import { CountersignButton } from '@/components/market/exits-panel'
import type { Locale } from '@/i18n/routing'
import { marketRefusalRule } from '@/lib/actions/market-seller/refusals'
import { can } from '@/lib/auth/access'
import { listOf } from '@/lib/fmt/list'
import { isUuid } from '@/lib/ids'
import { documentView, envelopeById, inboxOf } from '@/lib/queries/market-seller/documents'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { bannerLabels, glosses } from '../../_components/labels'
import { MarketFrame, marketGate } from '../../_components/market-frame'

export default async function DocumentPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params
  setRequestLocale(locale)
  const s = await getTranslations('market-seller')
  const m = await getTranslations('market-common')
  const x = await getTranslations('transfers')
  const c = await getTranslations('common')
  const current = routes.market.document(id)
  /* The list this record belongs to: every signed text, Settings › Agreements. */
  const list = settingsHref('agreements')
  const gate = await marketGate({ current })
  if (!gate.ok) {
    return (
      <MarketFrame locale={locale} current={current} title={s('signatures.documentTitle')}>
        {gate.view}
      </MarketFrame>
    )
  }
  const doc = isUuid(id) ? await documentView(gate.tenant, id) : null
  const g = await glosses()
  if (!doc) {
    return (
      <MarketFrame locale={locale} current={current} title={s('signatures.documentTitle')}>
        <EmptyState sentence={s('signatures.notFound')} action={{ label: x('documents.title'), href: list }} />
      </MarketFrame>
    )
  }

  const matches = doc.recomputed !== null && doc.recomputed === doc.sha256
  // The envelope over this document, as the reader's own inbox sees it (it names this person
  // only when they are on it), and its signers for the Signatures fold.
  const row = (await inboxOf(gate.tenant)).find((r) => r.documentId === doc.id && r.envelopeId !== null) ?? null
  const envelope = row?.envelopeId ? await envelopeById(row.envelopeId, gate.tenant) : null
  const waitsOnMe = row !== null && row.myRole !== null && !row.iHaveSigned && row.envelopeState !== 'declined'
  const maySign = waitsOnMe && can(gate.session, 'signature.sign') && matches
  /** Whether one signer has signed, read off the envelope's state: `signed` once every signer
   *  clicked, `countersigned` once everyone did (adapters/real/esign.ts, core.esign_sign). */
  const hasSigned = (signer: { userId: string; role: 'signer' | 'countersigner' }): boolean =>
    row?.envelopeState === 'countersigned' ||
    (signer.role === 'signer' && row?.envelopeState === 'signed') ||
    (signer.userId === gate.session.userId && row?.iHaveSigned === true)
  const signers = envelope?.signers ?? []
  const signed = signers.filter(hasSigned).map((p) => p.name)
  const waiting = signers.filter((p) => !hasSigned(p)).map((p) => p.name)
  const name = g.document(doc.kind)

  return (
    <MarketFrame locale={locale} current={current} title={name} aside={<InlineLink href={list}>{x('documents.title')}</InlineLink>}>
      <div className="flex max-w-[60rem] flex-col gap-4" data-document={doc.kind} data-template="document">
        {signers.length > 0 ? (
          <p className="m-0 max-w-[68ch] text-footnote text-muted-foreground" data-document-signers="">
            {signed.length > 0 ? x('document.signedBy', { names: listOf(signed, locale as Locale) }) : null}
            {signed.length > 0 && waiting.length > 0 ? ' ' : null}
            {waiting.length > 0 ? x('document.waitingFor', { names: listOf(waiting, locale as Locale) }) : null}
          </p>
        ) : null}

        <p className="m-0 text-body" data-document-integrity={matches ? 'unchanged' : 'changed'}>
          {matches ? m('document.unchanged') : m('document.changed')}
        </p>

        {matches ? (
          doc.text ? (
            <pre className="m-0 max-w-[68ch] font-sans text-body whitespace-pre-wrap break-words" data-testid="document-bytes">
              {pretty(doc.text)}
            </pre>
          ) : null
        ) : (
          /* SEC-063: bytes that do not hash to the record are not shown as the document. */
          <Refusal
            code="document_unavailable"
            rule={marketRefusalRule('document_unavailable')}
            message={s('refusals.document_unavailable')}
            labels={{ label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }}
          />
        )}

        {maySign && row?.envelopeId ? (
          <div data-page-actions="">
            <CountersignButton
              envelopeId={row.envelopeId}
              variant="default"
              labels={{ submit: s('signatures.sign'), submitting: s('wizard.submitting'), banner: await bannerLabels() }}
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-3 border-t pt-3">
          <Fold name="fingerprints" summary={c('fingerprint')}>
            <KeyValueList
              bordered={false}
              items={[
                { label: s('signatures.recorded'), value: <code className="break-all text-caption" data-testid="sha-recorded">{doc.sha256}</code> },
                { label: s('signatures.recomputed'), value: <code className="break-all text-caption" data-testid="sha-recomputed">{doc.recomputed ?? '—'}</code> },
                { label: s('signatures.col.at'), value: <Stamp iso={doc.uploadedAt} /> },
              ]}
            />
          </Fold>
          {signers.length > 0 ? (
            <Fold name="signatures" summary={x('document.signatures')}>
              <KeyValueList
                bordered={false}
                items={signers.map((p) => ({ label: p.name, value: hasSigned(p) ? x('document.signed') : x('document.waiting') }))}
              />
            </Fold>
          ) : null}
        </div>
      </div>
    </MarketFrame>
  )
}

function pretty(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}
