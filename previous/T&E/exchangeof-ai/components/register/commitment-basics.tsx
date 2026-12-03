'use client'
/* <CommitmentBasics> — the seven-field save (W3-L3, 26 Sep 2026; w3-register.md §4.4, W3-D3;
   BUILD-SPEC-W3-7 V4; DESIGN-DIRECTION T4 "Commitment form").

   Six fields — Name, Provider, Kind, Amount (with its currency), Starts, Ends — and Save on the
   first screen; the OPTIONAL Order Form is the first thing in the closed "More details" fold
   (Round 4 · P13/P14: a form that opens on a drop zone had three more controls and a sentence
   about it before its first field). No citation is asked for anywhere (founder, 9 Oct 2026;
   plan 3a: "every paperwork step goes"): the Cite buttons are gone, and a citation already on
   file is carried by the save untouched. Every other term is saved as "Not entered yet" and sits
   in a closed **More details** fold — listed with its state and no citation; on an existing
   commitment each one opens its own screen (components/register/term-step.tsx). Only the two a
   transfer reads (`SELL_TERMS`: committed rate, model lock) are needed to sell, and they say so;
   nothing else waits on the fold but the optional colleague's check.

   The same component is the Edit flow's first step (`?term=basics`), prefilled, with the Order
   Form replaceable and — Edit only, closed — the optional details the old long form carried
   (source account, part of, announced changes). It posts `saveCommitmentAction`
   (lib/actions/register/commitments.ts): the basics, the three clauses, the stored
   `documentId` (never a file), and on an edit the version the screen read.

   What goes where:
     · an error sits at its field (DESIGN-DIRECTION X3): an end before the start (`term_invalid`)
       under Ends; everything else is the area's banner above the form;
     · saved, the page moves on — to the new record (its "{n} terms are not entered yet." and
       Finish the terms), or to the flow's next step — so success is the next screen, not a toast.

   The footer is sticky on a wide screen, and below 768 px the one filled button docks above the
   bottom bar, 44 px tall (T4; PageHeader's dock, the same classes). Stock parts only: Input,
   InputGroup, Select, Textarea, Button (components/ui/**, unmodified); the date is the house
   <DateField>. */
import { useEffect, useState, type ReactNode } from 'react'

import { DateField } from '@/components/app/date-field'
import { Fold } from '@/components/app/fold'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { InlineLink } from '@/components/app/inline-link'
import { Link, useRouter } from '@/i18n/navigation'
import { saveCommitmentAction } from '@/lib/actions/register/commitments'
import { routes } from '@/lib/routes'
import type { BasicsDefaults, MoreDetails, Option } from './commitment-labels'
import { Banner, RegisterForm, Submit, type BannerLabels } from './form'
import { OrderFormDrop, OrderFormForm, type DropRefusal, type OrderFormDropLabels, type StoredDocument } from './order-form-drop'

export type BasicsLabels = {
  field: { label: string; provider: string; kind: string; amount: string; currency: string; startsOn: string; endsOn: string }
  /** The provider select's placeholder, and the kind's. */
  providerPick: string
  kindPick: string
  /** The date field's accessible name when it has none of its own. */
  datePick: string
  /** "Save commitment" (New) or "Save and next" / "Save" (the flow's basics step). */
  submit: string
  working: string
  cancel: string
  /** Edit only: the closed fold of optional details. */
  details?: {
    summary: string; providerAccountId: string; parentCommitmentId: string; stepChanges: string; stepChangesHint: string
    /** 0213 (the SEAMS lane, item 15): the provider's own id for the commitment, and which kind of id it is. */
    providerCommitmentRef: string; providerCommitmentRefHint: string; providerCommitmentRefInvalid: string; providerCommitmentKindInvalid: string
    providerCommitmentKind: string; providerCommitmentKinds: readonly Option[]
  }
  termInvalid: string
  banner: BannerLabels
}

/* A dock that is the page header's (components/app/page-header.tsx `DOCK`): fixed above the
   customer bottom bar below 768 px, full width and 44 px tall; in the flow at md and up. */
const DOCKED = 'max-md:fixed max-md:inset-x-4 max-md:z-30 max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.5rem)] max-md:[&>button]:h-11 max-md:[&>button]:w-full'

/** One labelled field: the label above, the control, then what is wrong with it. */
function Field({ id, label, children, error }: { id: string; label: string; children: ReactNode; error?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error}
    </div>
  )
}

function Choice({ id, name, options, defaultValue, placeholder, invalid, label }: { id: string; name: string; options: readonly Option[]; defaultValue: string; placeholder: string; invalid?: boolean; label?: string }) {
  return (
    <Select name={name} defaultValue={defaultValue || undefined}>
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid || undefined} aria-label={label}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** After an `ok`, the next screen. `useRouter` is @/i18n/navigation's (rule 11). */
function GoTo({ href }: { href: string }) {
  const router = useRouter()
  useEffect(() => {
    router.push(href)
  }, [router, href])
  return null
}

/** A citation already on file, carried by the save as it is (no field draws one any more). */
function KeepClause({ field, clause }: { field: string; clause: { page: string; quote: string; unknown: boolean } }) {
  if (!clause.page && !clause.quote && !clause.unknown) return null
  return (
    <>
      <input type="hidden" name={`clause.${field}.page`} value={clause.page} />
      <input type="hidden" name={`clause.${field}.quote`} value={clause.quote} />
      {clause.unknown ? <input type="hidden" name={`clause.${field}.unknown`} value="on" /> : null}
    </>
  )
}

/** The closed "More details" fold: the optional Order Form first, then every term but the basics
 *  with its state in words, then (Edit only) the optional details the old long form carried. On an
 *  existing commitment each term opens its own screen; on a new one the note says they come after
 *  the save. The two a transfer reads say "Needed to sell". Open when the page comes back from a
 *  no-JavaScript upload, so the answer (stored, or refused) is on screen. */
function MoreDetailsFold({ more, drop, open, children }: { more: MoreDetails; drop: ReactNode; open: boolean; children?: ReactNode }) {
  return (
    <Fold name="more-details" summary={more.summary} hint={more.hint} open={open}>
      <div className="flex flex-col gap-4 pt-1">
        {drop}
        <div className="flex flex-col gap-2">
          {more.note ? <p className="m-0 text-footnote text-muted-foreground">{more.note}</p> : null}
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-footnote" data-more-details="">
            {more.rows.map((r) => (
              <li key={r.key} data-more-term={r.key} className="flex flex-wrap items-baseline gap-x-2">
                {r.href ? <InlineLink href={r.href}>{r.label}</InlineLink> : <span>{r.label}</span>}
                {r.state ? <span className="text-muted-foreground">{r.state}</span> : null}
                {r.sell ? <span className="text-muted-foreground" data-needed-to-sell="">· {more.neededToSell}</span> : null}
              </li>
            ))}
          </ul>
        </div>
        {children}
      </div>
    </Fold>
  )
}

/** The id of the empty upload <form> the Order Form zone posts through (outside the basics' form). */
const UPLOAD_FORM = 'order-form-upload-form'

const errorLine = (id: string, text: string) => (
  <p id={id} role="alert" className="m-0 text-caption text-destructive">
    {text}
  </p>
)

export function CommitmentBasics({
  d,
  locale,
  providers,
  kinds,
  details,
  more,
  drop,
  next,
  cancelHref,
  labels,
}: {
  d: BasicsDefaults
  locale: 'en' | 'tr'
  providers: readonly Option[]
  kinds: readonly Option[]
  /** Edit only: the Source account and Part of options. */
  details?: { accounts: readonly Option[]; parents: readonly Option[] }
  /** The closed "More details" fold (`moreDetails`, commitment-labels.ts): the Order Form is its first row. */
  more: MoreDetails
  drop: {
    action: string
    maxBytes: number
    /** The Order Form on file, or the one the upload handler just stored (`?document=`). */
    initial: StoredDocument | null
    /** True when `initial` was stored just now and still has to be named to the save. */
    initialIsNew: boolean
    refused: DropRefusal | null
    labels: OrderFormDropLabels
  }
  /** Where a saved form goes: the record it made (New), or the flow's next step (internal href). */
  next: { to: 'record' } | { to: 'href'; href: string }
  cancelHref: string
  labels: BasicsLabels
}) {
  // Only an Order Form stored on THIS screen is named to the save; one already on file is left
  // as it is (the action keeps `source_document_id` when `documentId` is absent).
  const [documentId, setDocumentId] = useState<string | null>(d.id && !drop.initialIsNew ? null : (drop.initial?.documentId ?? null))
  const [currency, setCurrency] = useState<'USD' | 'TRY'>(d.currency)
  const hidden: Record<string, string> = {}
  if (d.id) hidden.id = d.id
  if (d.version !== undefined) hidden.version = String(d.version)
  if (documentId) hidden.documentId = documentId
  const f = labels.field

  return (
    <div data-commitment-basics className="flex max-w-[35rem] flex-col gap-6">
      <OrderFormForm id={UPLOAD_FORM} action={drop.action} commitmentId={d.id} />
      <RegisterForm action={saveCommitmentAction} locale={locale} hidden={hidden} className="flex flex-col gap-4 max-md:pb-16">
        {(state) => {
          const refusedCode = state.status === 'refused' ? state.code : null
          const endsRefused = refusedCode === 'term_invalid'
          const invalid = (name: string) => state.status === 'invalid' && Boolean(state.fields[name])
          const done = state.status === 'ok' && state.ref ? (next.to === 'record' ? routes.register.commitment(state.ref) : next.href) : null
          return (
            <>
              {done ? <GoTo href={done} /> : null}
              {/* The field-level refusals are said at their fields below, not twice. */}
              {endsRefused ? null : <Banner state={state} labels={labels.banner} fieldNames={f} anchors={ANCHORS} />}

              <Field id="cm-label" label={f.label}>
                <Input id="cm-label" name="label" defaultValue={d.label} maxLength={200} required aria-invalid={invalid('label') || undefined} />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="cm-provider" label={f.provider}>
                  <Choice id="cm-provider" name="provider" options={providers} defaultValue={d.provider} placeholder={labels.providerPick} invalid={invalid('provider')} />
                </Field>
                <Field id="cm-kind" label={f.kind}>
                  <Choice id="cm-kind" name="kind" options={kinds} defaultValue={d.kind} placeholder={labels.kindPick} invalid={invalid('kind')} />
                </Field>
              </div>

              <Field id="cm-amount" label={f.amount}>
                <div className="flex flex-wrap items-start gap-2">
                  <InputGroup className="w-auto min-w-0 flex-1 basis-48">
                    <InputGroupAddon align="inline-start">
                      <InputGroupText>{currency === 'USD' ? '$' : 'TRY'}</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput id="cm-amount" name="amount" inputMode="decimal" defaultValue={d.amount} required aria-invalid={invalid('amount') || undefined} />
                  </InputGroup>
                  <Select name="currency" value={currency} onValueChange={(v) => setCurrency(v === 'TRY' ? 'TRY' : 'USD')}>
                    <SelectTrigger className="w-24" aria-label={f.currency}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="TRY">TRY</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="cm-starts" label={f.startsOn}>
                  <DateField id="cm-starts" name="startsOn" defaultValue={d.startsOn} required locale={locale} invalid={invalid('startsOn')} />
                </Field>
                <Field id="cm-ends" label={f.endsOn} error={endsRefused ? errorLine('cm-ends-error', labels.termInvalid) : null}>
                  <div className="flex flex-wrap items-start gap-2">
                    <DateField
                      id="cm-ends"
                      name="endsOn"
                      defaultValue={d.endsOn}
                      required
                      locale={locale}
                      invalid={invalid('endsOn') || endsRefused}
                      describedBy={endsRefused ? 'cm-ends-error' : undefined}
                      className="min-w-0 flex-1 basis-40"
                    />
                  </div>
                </Field>
              </div>

              {/* No citation is asked for (9 Oct 2026), but one already on file is carried: a basics
                  save replaces all three clauses together. */}
              <KeepClause field="amount" clause={d.clauses.amount} />
              <KeepClause field="starts_on" clause={d.clauses.starts_on} />
              <KeepClause field="ends_on" clause={d.clauses.ends_on} />

              <MoreDetailsFold
                more={more}
                open={drop.initialIsNew || drop.refused !== null}
                drop={
                  <OrderFormDrop
                    action={drop.action}
                    commitmentId={d.id}
                    maxBytes={drop.maxBytes}
                    initial={drop.initial}
                    refused={drop.refused}
                    onStored={(doc) => setDocumentId(doc.documentId)}
                    labels={drop.labels}
                    formId={UPLOAD_FORM}
                  />
                }
              >
                {details && labels.details ? (
                  <div className="flex flex-col gap-4" data-commitment-details="">
                    <Field id="cm-account" label={labels.details.providerAccountId}>
                      <Choice id="cm-account" name="providerAccountId" options={details.accounts} defaultValue={d.providerAccountId} placeholder="—" />
                    </Field>
                    <Field id="cm-parent" label={labels.details.parentCommitmentId}>
                      <Choice id="cm-parent" name="parentCommitmentId" options={details.parents} defaultValue={d.parentCommitmentId} placeholder="—" />
                    </Field>
                    <Field id="cm-steps" label={labels.details.stepChanges}>
                      <Textarea id="cm-steps" name="stepChanges" defaultValue={d.stepChanges} rows={3} aria-describedby="cm-steps-hint" />
                      <p id="cm-steps-hint" className="m-0 text-caption text-muted-foreground">
                        {labels.details.stepChangesHint}
                      </p>
                    </Field>
                    {/* 0213: the provider's own id and its kind (both, or an empty id for neither). */}
                    <Field
                      id="cm-provider-ref"
                      label={labels.details.providerCommitmentRef}
                      error={invalid('providerCommitmentRef') ? errorLine('cm-provider-ref-error', labels.details.providerCommitmentRefInvalid) : undefined}
                    >
                      <Input
                        id="cm-provider-ref"
                        name="providerCommitmentRef"
                        defaultValue={d.providerCommitmentRef}
                        maxLength={512}
                        autoComplete="off"
                        spellCheck={false}
                        aria-describedby="cm-provider-ref-hint"
                        aria-invalid={invalid('providerCommitmentRef') || undefined}
                        data-commitment-provider-ref=""
                      />
                      <p id="cm-provider-ref-hint" className="m-0 text-caption text-muted-foreground">
                        {labels.details.providerCommitmentRefHint}
                      </p>
                    </Field>
                    <Field
                      id="cm-provider-kind"
                      label={labels.details.providerCommitmentKind}
                      error={invalid('providerCommitmentKind') ? errorLine('cm-provider-kind-error', labels.details.providerCommitmentKindInvalid) : undefined}
                    >
                      <Choice
                        id="cm-provider-kind"
                        name="providerCommitmentKind"
                        options={labels.details.providerCommitmentKinds}
                        defaultValue={d.providerCommitmentKind}
                        placeholder="—"
                        invalid={invalid('providerCommitmentKind')}
                      />
                    </Field>
                  </div>
                ) : null}
              </MoreDetailsFold>

              <div className="flex flex-wrap items-center gap-3 border-t border-border bg-background py-3 md:sticky md:bottom-0">
                <div className={DOCKED}>
                  <Submit label={labels.submit} pendingLabel={labels.working} size="lg" />
                </div>
                <Button asChild variant="ghost" size="lg">
                  <Link href={cancelHref}>{labels.cancel}</Link>
                </Button>
              </div>
            </>
          )
        }}
      </RegisterForm>
    </div>
  )
}

/** Form field → the id of its control, for the banner's "Go to the first one". */
const ANCHORS: Readonly<Record<string, string>> = {
  label: 'cm-label',
  provider: 'cm-provider',
  kind: 'cm-kind',
  amount: 'cm-amount',
  currency: 'cm-amount',
  startsOn: 'cm-starts',
  endsOn: 'cm-ends',
  providerAccountId: 'cm-account',
  parentCommitmentId: 'cm-parent',
  stepChanges: 'cm-steps',
  providerCommitmentRef: 'cm-provider-ref',
  providerCommitmentKind: 'cm-provider-kind',
}
