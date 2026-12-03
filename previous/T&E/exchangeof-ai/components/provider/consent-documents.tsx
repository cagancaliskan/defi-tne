/* <ConsentDocuments> — what `/provider/consents/[id]` asks the authority to consent to: the
   consent letter, the transfer terms (the slice schedule) and the listing's constraints, drawn
   ABOVE the Consent and Refuse forms (Wave 0, G4 — 24 Sep 2026; plan §4 "Before Consent, the
   request sheet shows the letter, the schedule, units, instrument, constraints").

   Everything here comes from `consentDetail().documents` (lib/queries/provider/consents.ts),
   which re-hashed each document's bytes and returned its WHITELISTED fields only when they
   still hash to what was recorded when the request was sent. So a document that is not
   `intact` draws its status sentence and no field at all: a letter whose bytes changed is not
   shown as if it were the letter that was sent. The schedule's price never reaches this
   component (decision D3); nor does either tenant id.

   Numbers through <Rate>, dates through <Stamp dateOnly>. The provider, instrument, region and
   data class read as their NAMES (lib/ui/labels.ts, Wave 1 closing gate), each code in `title`
   and `data-code` — the code is still the record's own word (CLAUDE.md rule 10), in the hashed
   document and the export; the reader meets the word first. Units and model slugs stay
   <code>: they are spelled the same in both locales and have no other name. The letter's broker-not-principal sentence is printed as the letter
   says it, because that sentence IS the document. The two hashes sit in a fold: the reader
   needs to know the documents are unchanged, not to read sixty-four hex digits.

   Built from the house primitives — <Panel> (the shadcn Card), the shared fact rows (<KeyValueList>), the
   house <Fold> (its chevron since Round 4 · Part 1) — and nothing new to look at: a fix, not a component. Server component. */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { Panel } from '@/components/app/panel'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { dataClassLabel, instrumentLabel, providerLabel, regionLabel } from '@/lib/ui/labels'
import type { ConsentDocument, ConsentDocuments as Documents } from '@/lib/queries/provider/consents'

type Row = { key: string; label: string; value: ReactNode }

function Rows({ rows }: { rows: Row[] }) {
  return <KeyValueList dense items={rows.map((r) => ({ label: r.label, value: <span className="[overflow-wrap:anywhere]">{r.value}</span>, attrs: { 'data-field': r.key } }))} />
}

/** A code read as its name, the code itself one hover away and in `data-code`. */
const named = (name: string, code: string) => (
  <span title={code} data-code={code}>
    {name}
  </span>
)

const units = (v: string, unit: string | null) => (
  <>
    <Rate v={v} unit="count" decimals={0} />
    {unit ? (
      <>
        {' '}
        <code>{unit}</code>
      </>
    ) : null}
  </>
)

export async function ConsentDocuments({ documents }: { documents: Documents }) {
  const t = await getTranslations('provider')
  const root = await getTranslations()
  const f = (k: string) => t(`consents.documents.field.${k}` as never)
  const status = (d: ConsentDocument<unknown>) => t(`consents.documents.status.${d.status}` as never)
  const { letter, schedule, constraints } = documents

  const letterRows: Row[] = []
  const l = letter.fields
  if (l) {
    if (l.toAuthority) letterRows.push({ key: 'toAuthority', label: f('toAuthority'), value: l.toAuthority })
    if (l.provider) letterRows.push({ key: 'provider', label: f('provider'), value: named(providerLabel(root, l.provider), l.provider) })
    if (l.seller) letterRows.push({ key: 'seller', label: f('seller'), value: l.seller })
    if (l.buyer) letterRows.push({ key: 'buyer', label: f('buyer'), value: l.buyer })
    if (l.instrument) letterRows.push({ key: 'instrument', label: f('instrument'), value: named(instrumentLabel(root, l.instrument), l.instrument) })
    if (l.units) letterRows.push({ key: 'units', label: f('units'), value: units(l.units, l.unit) })
    if (l.expiresOn) letterRows.push({ key: 'expiresOn', label: f('expiresOn'), value: <Stamp iso={l.expiresOn} mode="dateOnly" /> })
    if (l.transferBy) letterRows.push({ key: 'transferBy', label: f('transferBy'), value: <Stamp iso={l.transferBy} mode="dateOnly" /> })
    if (l.consentBasis === 'standing_carve_out') {
      // A notice of a consent recorded under the provider's standing carve-out (0609): the letter is
      // not "unlimited", it says nothing is asked. The stored notice is EN only, so the screen
      // words it in the reader's language (provider.requests.sheet.recordedByCarveOut).
      letterRows.push({ key: 'scope', label: f('scope'), value: t('requests.sheet.recordedByCarveOut') })
    } else if (l.perTransaction !== null) {
      letterRows.push({ key: 'scope', label: f('scope'), value: t(l.perTransaction ? 'consents.documents.perTransaction' : 'consents.documents.notPerTransaction') })
    }
    if (l.brokerNotPrincipal) letterRows.push({ key: 'brokerNotPrincipal', label: f('brokerNotPrincipal'), value: l.brokerNotPrincipal })
  }

  const scheduleRows: Row[] = []
  const s = schedule.fields
  if (s) {
    if (s.instrument) scheduleRows.push({ key: 'instrument', label: f('instrument'), value: named(instrumentLabel(root, s.instrument), s.instrument) })
    if (s.units) scheduleRows.push({ key: 'units', label: f('units'), value: units(s.units, s.unit) })
  }

  const constraintRows: Row[] = []
  if (constraints) {
    if (constraints.modelLock.length) constraintRows.push({ key: 'modelLock', label: f('modelLock'), value: <code>{constraints.modelLock.join(', ')}</code> })
    if (constraints.region) constraintRows.push({ key: 'region', label: f('region'), value: named(regionLabel(root, constraints.region), constraints.region) })
    if (constraints.dataClass) constraintRows.push({ key: 'dataClass', label: f('dataClass'), value: named(dataClassLabel(root, constraints.dataClass), constraints.dataClass) })
    if (constraints.workloadRestriction) constraintRows.push({ key: 'workloadRestriction', label: f('workloadRestriction'), value: constraints.workloadRestriction })
  }

  const block = (key: 'letter' | 'schedule', d: ConsentDocument<unknown>, rows: Row[]) => (
    <div className="grid grid-cols-1 gap-2" data-consent-document={key} data-status={d.status}>
      <h3 className="m-0 text-footnote font-medium">{t(`consents.documents.${key}` as never)}</h3>
      {d.status === 'intact' ? <Rows rows={rows} /> : <p className="m-0 text-muted-foreground">{status(d)}</p>}
    </div>
  )

  const hashRow = (key: 'letter' | 'schedule', d: ConsentDocument<unknown>): Row => ({
    key,
    label: t(`consents.documents.${key}` as never),
    value: (
      <span className="grid grid-cols-1 gap-0.5">
        {d.recordedSha256 ? <code className="break-all text-caption">{d.recordedSha256}</code> : null}
        <span className="text-muted-foreground">{status(d)}</span>
        {d.status === 'changed' && d.currentSha256 ? (
          <span className="text-muted-foreground">
            {t('consents.documents.currentHash')} <code className="break-all text-caption">{d.currentSha256}</code>
          </span>
        ) : null}
      </span>
    ),
  })

  return (
    <Panel title={t('consents.documents.title')}>
      <div className="grid grid-cols-1 gap-5" data-consent-documents data-answerable={documents.answerable ? 'true' : 'false'}>
        {block('letter', letter, letterRows)}
        {block('schedule', schedule, scheduleRows)}
        {constraintRows.length > 0 && (
          <div className="grid grid-cols-1 gap-2" data-consent-constraints>
            <h3 className="m-0 text-footnote font-medium">{t('consents.documents.constraints')}</h3>
            <Rows rows={constraintRows} />
          </div>
        )}
        {/* The house fold, with its chevron (Round 4 · Part 1, polish §1.6): it was a bare <details>. */}
        <Fold name="hashes" summary={t('consents.documents.hashes')}>
          <Rows rows={[hashRow('letter', letter), hashRow('schedule', schedule)]} />
        </Fold>
      </div>
    </Panel>
  )
}
