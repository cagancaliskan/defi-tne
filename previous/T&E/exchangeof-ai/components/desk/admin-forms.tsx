'use client'
/* The smaller CRUD forms: authorities, providers (contacts/offer-ladder/phase-exit/never-
   list/carve-outs), instruments, reference rows, renewals. Grouped in one file — each is a
   few fields, and reading them side by side is how the same idempotency/refusal shape is
   checked across all of them (mirrors components/auth/simple-forms.tsx's own reasoning).

   Two defects ran through every form here.

   FORTY-FIVE BOXES WITH NO NAME. `placeholder="provider"` is not an accessible name, it is
   an English literal in a two-locale product, and it disappears the moment someone starts
   typing. Every control now takes its name from `DeskFieldLabels`, which the page resolves
   once from `desk.fields.*` — so the box is announced, and it is announced in the reader's
   language. The placeholder stays where it is genuinely a hint.

   THREE ONE-CLICK ENDINGS. Deactivating an authority, putting a provider on the never-list
   and applying a signed carve-out are all "once, and not again" — and all three were a plain
   button. They go through <ConfirmSubmit>, which states the consequence before the real
   submit appears. Un-never-listing is the recovery from the never-list, so it does not ask.

   IN A SHEET (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.3–§6.5). Desk › Providers, Rates
   and Reports open these forms in a sheet over their page — the existing form, one at a time, never
   an always-open panel. A form given `doneHref` says "Recorded." and replaces the sheet's address
   with it once the write goes through (<DeskForm doneHref>), so the page under the sheet draws the new row;
   a form without one behaves as it always did. */
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Button } from '@/components/ui/button'
import { fieldValue } from './action-state'
import { confirmAuthorityAction, createAuthorityAction, deactivateAuthorityAction } from '@/lib/actions/desk/authorities'
import { addCarveOutAction, applyCarveOutAction, logOfferLadderAction, recordPhaseExitAction, recordProviderContactAction, setNeverListedAction } from '@/lib/actions/desk/providers'
import { changeInstrumentModeAction } from '@/lib/actions/desk/instruments'
import { addFxRateAction, addInstrumentRateAction, addPricePointAction } from '@/lib/actions/desk/reference'
import { recordRenewalObservationAction } from '@/lib/actions/desk/renewals'
import { DeskForm, SubmitButton, type DeskFormLabels } from './desk-form'
import { PRICE_MODES, RATE_BASES, type DeskEnumGlosses, type DeskFieldLabels } from './labels'

type L = DeskFormLabels & { submitting: string }
type ConfirmL = { confirmTitle: string; confirmConsequence: string; cancel: string }
type F = { fields: DeskFieldLabels }
const input = 'r border border-border bg-background px-2 py-1 text-caption transition-colors hover:border-border'
/** `doneHref`: the address the sheet moves to once the write goes through (see IN A SHEET). */
type Done = { doneHref?: string }

export function NewAuthorityForm({
  labels,
  fields,
  doneHref,
  provider,
}: { labels: L & { newAuthority: string; channelEvidence: string } } & F & Done & { /** The provider the sheet was opened for. */ provider?: string }) {
  return (
    <DeskForm action={createAuthorityAction} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <input name="provider" defaultValue={fieldValue(state, 'provider') ?? provider} required aria-label={fields.provider} placeholder={fields.provider} className={input} />
          <input name="instrument" defaultValue={fieldValue(state, 'instrument')} aria-label={fields.instrumentOptional} placeholder={fields.instrument} className={input} />
          <input name="personName" defaultValue={fieldValue(state, 'personName')} required aria-label={fields.personName} placeholder={fields.personName} className={input} />
          <input name="role" defaultValue={fieldValue(state, 'role')} aria-label={fields.role} placeholder={fields.role} className={input} />
          <input name="email" defaultValue={fieldValue(state, 'email')} type="email" aria-label={fields.email} placeholder={fields.email} className={input} />
          <select name="channelEstablishedIndependently" defaultValue={fieldValue(state, 'channelEstablishedIndependently') ?? 'false'} aria-label={fields.channelQuestion} className={input}>
            <option value="true">{fields.channelIndependent}</option>
            <option value="false">{fields.channelNotVerified}</option>
          </select>
          {/* SEC-006 — the document showing how the channel was reached, attached now or,
              failing that, at confirmation (ConfirmAuthorityForm asks for it again then). */}
          <input name="channelEvidence" type="file" aria-label={labels.channelEvidence} className={`${input} file:mr-2`} />
          <SubmitButton label={labels.newAuthority} pendingLabel={labels.submitting} size="sm" />
        </div>
      )}
    </DeskForm>
  )
}

/** SEC-006 — a name on the register is verified by a desk lead or a compliance seat other
 *  than the one who registered it (`confirmAuthorityAction` refuses anyone else), against
 *  the channel-evidence document. The page offers this only to an eligible viewer; asks for
 *  the file again only when none is attached yet (`needsEvidence`).
 *
 *  SECURITY-R2 SEC2-003 (hand-off H-7): the second person no longer confirms blind. The form
 *  says where the consent letters go ("Letters go to {email}."), flags an address that is not on
 *  one of the provider's own domains, and opens the evidence itself (the audited download
 *  beside the register) — the action refuses `evidence_not_opened` until this person has opened
 *  it. It posts the page's `fingerprint` of what it showed, so an entry edited between the page
 *  and the click is refused `authority_changed`, never confirmed as someone else. The sentences
 *  come worded from the server; W6 redesigns the confirm as a sheet (V16). */
export function ConfirmAuthorityForm({
  authorityId,
  fingerprint,
  needsEvidence,
  letterTo,
  domainUnknown,
  evidenceHref,
  labels,
}: {
  authorityId: string
  /** `authorityFingerprint` of the row as drawn (lib/queries/desk/reference.ts). */
  fingerprint: string
  needsEvidence: boolean
  /** "Letters go to {email}.", or null when the entry has no address. */
  letterTo: string | null
  /** "This address is not on a known {provider} domain.", or null. */
  domainUnknown: string | null
  /** The locale-prefixed evidence download, or null when none is attached yet. */
  evidenceHref: string | null
  labels: L & { confirm: string; channelEvidence: string; openEvidence: string }
}) {
  return (
    <DeskForm action={confirmAuthorityAction} hidden={{ authorityId, fingerprint }} labels={labels}>
      {() => (
        <span className="flex flex-col gap-2" data-authority-confirm={authorityId}>
          {letterTo ? <span className="text-caption [overflow-wrap:anywhere]" data-letter-to="">{letterTo}</span> : null}
          {domainUnknown ? <span className="text-caption text-muted-foreground" data-domain-unknown="">{domainUnknown}</span> : null}
          <span className="flex flex-wrap items-center gap-2">
            {evidenceHref ? (
              /* A file, not a page: a native <a download> inside the stock outline Button, as the
                 Order Form on the terms check. */
              <Button asChild variant="outline" size="sm">
                <a href={evidenceHref} download data-open-evidence="">
                  {labels.openEvidence}
                </a>
              </Button>
            ) : null}
            {needsEvidence && <input name="channelEvidence" type="file" required aria-label={labels.channelEvidence} className={`${input} file:mr-2`} />}
            <SubmitButton label={labels.confirm} pendingLabel={labels.submitting} size="sm" />
          </span>
        </span>
      )}
    </DeskForm>
  )
}

export function DeactivateAuthorityForm({ authorityId, labels, doneHref }: { authorityId: string; labels: L & ConfirmL & { deactivate: string } } & Done) {
  return (
    <DeskForm action={deactivateAuthorityAction} hidden={{ authorityId }} labels={labels} doneHref={doneHref}>
      {() => (
        <ConfirmSubmit labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.deactivate, cancel: labels.cancel }}>
          <SubmitButton label={labels.deactivate} pendingLabel={labels.submitting} size="sm" />
        </ConfirmSubmit>
      )}
    </DeskForm>
  )
}

export function RecordContactForm({ provider, labels, fields, doneHref }: { provider: string; labels: L & { recordContact: string } } & F & Done) {
  return (
    <DeskForm action={recordProviderContactAction} hidden={{ provider }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <input name="personName" defaultValue={fieldValue(state, 'personName')} required aria-label={fields.personName} placeholder={fields.personName} className={input} />
          <input name="role" defaultValue={fieldValue(state, 'role')} aria-label={fields.role} placeholder={fields.role} className={input} />
          <input name="email" defaultValue={fieldValue(state, 'email')} type="email" aria-label={fields.email} placeholder={fields.email} className={input} />
          <input name="relationshipStrength" type="number" min="1" max="5" defaultValue={fieldValue(state, 'relationshipStrength') ?? '1'} required aria-label={fields.relationshipStrength} className={input} />
          <SubmitButton label={labels.recordContact} pendingLabel={labels.submitting} size="sm" />
        </div>
      )}
    </DeskForm>
  )
}

export function OfferLadderForm({ provider, labels, fields, doneHref }: { provider: string; labels: L & { logRung: string; rungOffered: string; rungDeclined: string } } & F & Done) {
  return (
    <DeskForm action={logOfferLadderAction} hidden={{ provider }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <select name="rung" required defaultValue={fieldValue(state, 'rung')} aria-label={fields.rung} className={input}>
            {[1, 2, 3, 4, 5].map((r) => (
              <option key={r} value={r}>{`${fields.rung} ${r}`}</option>
            ))}
          </select>
          <input name="ceilingUsd" defaultValue={fieldValue(state, 'ceilingUsd')} type="number" step="0.01" aria-label={fields.ceilingUsd} placeholder={fields.ceilingUsd} className={input} />
          <select name="outcome" required defaultValue={fieldValue(state, 'outcome')} aria-label={fields.outcome} className={input}>
            <option value="offered">{labels.rungOffered}</option>
            <option value="declined">{labels.rungDeclined}</option>
          </select>
          {/* The submit used to read "offered", which is one of the two OUTCOMES in the select
              beside it — so the button appeared to disagree with the answer. It names what the
              form does instead. */}
          <SubmitButton label={labels.logRung} pendingLabel={labels.submitting} size="sm" />
        </div>
      )}
    </DeskForm>
  )
}

export function PhaseExitForm({ provider, leg, labels, fields, doneHref }: { provider: string; leg: 'a_to_b' | 'b_to_c'; labels: L & { stageExit: string } } & F & Done) {
  return (
    <DeskForm action={recordPhaseExitAction} hidden={{ provider, leg }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <span className="flex items-center gap-2">
          <input name="evidence" defaultValue={fieldValue(state, 'evidence')} required aria-label={`${labels.stageExit} — ${fields.evidence}`} placeholder={fields.evidence} className={`${input} flex-1`} />
          <SubmitButton label={labels.stageExit} pendingLabel={labels.submitting} size="sm" />
        </span>
      )}
    </DeskForm>
  )
}

export function NeverListForm({
  provider,
  neverListed,
  labels,
  fields,
  doneHref,
}: { provider: string; neverListed: boolean; labels: L & ConfirmL & { neverList: string; unNeverList: string } } & F & Done) {
  const submit = <SubmitButton label={neverListed ? labels.unNeverList : labels.neverList} pendingLabel={labels.submitting} variant={neverListed ? 'outline' : 'default'} size="sm" />
  return (
    <DeskForm action={setNeverListedAction} hidden={{ provider, neverListed: String(!neverListed) }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <span className="flex flex-wrap items-center gap-2">
          {!neverListed && <input name="reason" defaultValue={fieldValue(state, 'reason')} aria-label={fields.reason} placeholder={fields.reason} className={input} />}
          {neverListed ? (
            submit
          ) : (
            <ConfirmSubmit labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.neverList, cancel: labels.cancel }}>{submit}</ConfirmSubmit>
          )}
        </span>
      )}
    </DeskForm>
  )
}

export function CarveOutForm({ provider, labels, fields, doneHref }: { provider: string; labels: L & { addCarveOut: string } } & F & Done) {
  return (
    <DeskForm action={addCarveOutAction} hidden={{ provider }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <span className="flex items-center gap-2">
          <input name="carveOut" defaultValue={fieldValue(state, 'carveOut')} required aria-label={fields.carveOut} placeholder={fields.carveOut} className={input} />
          <SubmitButton label={labels.addCarveOut} pendingLabel={labels.submitting} size="sm" />
        </span>
      )}
    </DeskForm>
  )
}

export function ApplyCarveOutForm({ provider, proposalId, labels }: { provider: string; proposalId: string; labels: L & ConfirmL & { apply: string } }) {
  return (
    <DeskForm action={applyCarveOutAction} hidden={{ provider, proposalId }} labels={labels}>
      {() => (
        <ConfirmSubmit tone="default" labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.apply, cancel: labels.cancel }}>
          <SubmitButton label={labels.apply} pendingLabel={labels.submitting} size="sm" />
        </ConfirmSubmit>
      )}
    </DeskForm>
  )
}

export function ChangeModeForm({
  instrumentRuleId,
  labels,
  fields,
  glosses,
}: { instrumentRuleId: string; labels: L & { changeMode: string } } & F & { glosses: DeskEnumGlosses }) {
  return (
    <DeskForm action={changeInstrumentModeAction} hidden={{ instrumentRuleId }} labels={labels}>
      {(state) => (
        <span className="flex flex-wrap items-center gap-2">
          <select name="priceMode" required defaultValue={fieldValue(state, 'priceMode')} aria-label={fields.priceMode} className={input}>
            {PRICE_MODES.map((m) => (
              <option key={m} value={m}>{glosses.priceMode[m]}</option>
            ))}
          </select>
          <input name="triggerFacts" defaultValue={fieldValue(state, 'triggerFacts')} required aria-label={fields.triggerFacts} placeholder={fields.triggerFacts} className={`${input} flex-1`} />
          <SubmitButton label={labels.changeMode} pendingLabel={labels.submitting} size="sm" />
        </span>
      )}
    </DeskForm>
  )
}

function RateBasisSelect({ label, glosses, value }: { label: string; glosses: DeskEnumGlosses; value?: string }) {
  return (
    <select name="rateBasis" required defaultValue={value} aria-label={label} className={input}>
      {RATE_BASES.map((b) => (
        <option key={b} value={b}>{glosses.rateBasis[b]}</option>
      ))}
    </select>
  )
}

export function AddPricePointForm({ labels, fields, glosses, doneHref }: { labels: L & { addRow: string } } & F & { glosses: DeskEnumGlosses } & Done) {
  return (
    <DeskForm action={addPricePointAction} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <input name="provider" defaultValue={fieldValue(state, 'provider')} required aria-label={fields.provider} placeholder={fields.provider} className={input} />
          <input name="model" defaultValue={fieldValue(state, 'model')} required aria-label={fields.model} placeholder={fields.model} className={input} />
          <input name="class" defaultValue={fieldValue(state, 'class')} required aria-label={fields.class} placeholder={fields.class} className={input} />
          <input name="region" defaultValue={fieldValue(state, 'region') ?? 'global'} aria-label={fields.region} placeholder={fields.region} className={input} />
          <input name="unit" defaultValue={fieldValue(state, 'unit')} required aria-label={fields.unit} placeholder={fields.unit} className={input} />
          <input name="rate" defaultValue={fieldValue(state, 'rate')} type="number" step="0.0000000001" required aria-label={fields.rate} placeholder={fields.rate} className={input} />
          <input name="currency" defaultValue={fieldValue(state, 'currency') ?? 'USD'} maxLength={3} required aria-label={fields.currency} className={`${input} uppercase`} />
          <RateBasisSelect label={fields.rateBasis} glosses={glosses} value={fieldValue(state, 'rateBasis')} />
          <SubmitButton label={labels.addRow} pendingLabel={labels.submitting} size="sm" />
        </div>
      )}
    </DeskForm>
  )
}

export function AddInstrumentRateForm({ labels, fields, glosses, doneHref }: { labels: L & { addRow: string } } & F & { glosses: DeskEnumGlosses } & Done) {
  return (
    <DeskForm action={addInstrumentRateAction} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <input name="instrument" defaultValue={fieldValue(state, 'instrument')} required aria-label={fields.instrument} placeholder={fields.instrument} className={input} />
          <input name="region" defaultValue={fieldValue(state, 'region') ?? 'global'} aria-label={fields.region} placeholder={fields.region} className={input} />
          <input name="dataClass" defaultValue={fieldValue(state, 'dataClass') ?? 'D2'} aria-label={fields.dataClass} placeholder={fields.dataClass} className={input} />
          <input name="unit" defaultValue={fieldValue(state, 'unit')} required aria-label={fields.unit} placeholder={fields.unit} className={input} />
          <input name="rate" defaultValue={fieldValue(state, 'rate')} type="number" step="0.0000000001" required aria-label={fields.rate} placeholder={fields.rate} className={input} />
          <input name="currency" defaultValue={fieldValue(state, 'currency') ?? 'USD'} maxLength={3} required aria-label={fields.currency} className={`${input} uppercase`} />
          <RateBasisSelect label={fields.rateBasis} glosses={glosses} value={fieldValue(state, 'rateBasis')} />
          <SubmitButton label={labels.addRow} pendingLabel={labels.submitting} size="sm" />
        </div>
      )}
    </DeskForm>
  )
}

export function AddFxRateForm({ labels, fields, doneHref }: { labels: L & { addRow: string } } & F & Done) {
  return (
    <DeskForm action={addFxRateAction} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <input name="base" defaultValue={fieldValue(state, 'base')} required maxLength={3} aria-label={fields.base} placeholder={fields.base} className={`${input} uppercase`} />
          <input name="quote" defaultValue={fieldValue(state, 'quote')} required maxLength={3} aria-label={fields.quote} placeholder={fields.quote} className={`${input} uppercase`} />
          <input name="rateDate" defaultValue={fieldValue(state, 'rateDate')} type="date" required aria-label={fields.rateDate} className={input} />
          <input name="rate" defaultValue={fieldValue(state, 'rate')} type="number" step="0.000001" required aria-label={fields.rate} placeholder={fields.rate} className={input} />
          <input name="source" defaultValue={fieldValue(state, 'source')} required aria-label={fields.source} placeholder={fields.source} className={input} />
          <SubmitButton label={labels.addRow} pendingLabel={labels.submitting} size="sm" />
        </div>
      )}
    </DeskForm>
  )
}

export function RecordRenewalForm({ labels, fields, doneHref }: { labels: L & { recordObservation: string } } & F & Done) {
  return (
    <DeskForm action={recordRenewalObservationAction} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <input name="provider" defaultValue={fieldValue(state, 'provider')} required aria-label={fields.provider} placeholder={fields.provider} className={input} />
          <input name="cohort" defaultValue={fieldValue(state, 'cohort')} required aria-label={fields.cohort} placeholder={fields.cohort} className={input} />
          <input name="asOf" defaultValue={fieldValue(state, 'asOf')} type="date" required aria-label={fields.asOf} className={input} />
          <input name="treatedRenewalRate" defaultValue={fieldValue(state, 'treatedRenewalRate')} type="number" step="0.0001" min="0" max="1" aria-label={fields.treatedRate} placeholder={fields.treatedRate} className={input} />
          <input name="controlRenewalRate" defaultValue={fieldValue(state, 'controlRenewalRate')} type="number" step="0.0001" min="0" max="1" aria-label={fields.controlRate} placeholder={fields.controlRate} className={input} />
          <input name="nTreated" defaultValue={fieldValue(state, 'nTreated')} type="number" min="0" required aria-label={fields.nTreated} placeholder={fields.nTreated} className={input} />
          <input name="nControl" defaultValue={fieldValue(state, 'nControl')} type="number" min="0" required aria-label={fields.nControl} placeholder={fields.nControl} className={input} />
          <SubmitButton label={labels.recordObservation} pendingLabel={labels.submitting} size="sm" />
        </div>
      )}
    </DeskForm>
  )
}
