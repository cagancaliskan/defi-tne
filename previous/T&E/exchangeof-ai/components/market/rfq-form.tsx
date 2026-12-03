'use client'
/* <RfqForm> — the Ask-for-prices sheet's form (20 §4 Mode 2). Deliberately has no field named
   `deliveryDate`/`delivery_date`/`deliveryStart` anywhere in its markup: Invariant 4 / 20
   §10 refuses the mere PRESENCE of such a field, and a form that offered one to remove
   would still be a form that could ship one back by mistake.

   ONE LAYOUT: the sheet's. The `page` layout (/market/rfq/new) and the `ticket` layout (the
   workspace ticket) had no caller after M4 (23 Sep 2026); both were deleted with debt 40
   (Round 4 · Part 2), and the hash pins that held them went with them
   (tests/unit/components/market/idempotency.test.ts now pins the sheet's shape).

     preset   the instrument the workspace has selected — a rule id or an instrument code —
              seeds the picker instead of the first rule. The picker stays when more than one
              rule is on offer; the reader may mean another one.
     sheet    the fields in the sheet's flow, and the one button in the sheet's footer outside
              the scroll area (<SheetFooter>; it names its form with `form=`). On `ok` it
              replaces itself with the new request's sheet (`sheetBase` is the workspace URL
              the sheet opens over).
   ⌘↵ / Ctrl↵ submits from any field (the form's own onKeyDown). The idempotency key rotates on
   RESULT IDENTITY: it used to rotate on a status change, and refused → refused kept the spent
   key (components/market/idempotency.ts). */
import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useRouter } from '@/i18n/navigation'
import { createRfq } from '@/lib/actions/market-buyer/rfq'
import { routes, withQuery } from '@/lib/routes'
import { isMarketBuyerRefusalCode, marketBuyerRefusalRule } from './refusals'
import { IDLE, fieldError, type MarketBuyerState } from './action-state'
import { submitOnCommandEnter, useIdempotencyKey } from './idempotency'
import { Refusal } from '@/components/app/refusal'
import { SheetFooter } from '@/components/app/route-sheet'
import { Rate } from '@/components/figure/rate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/** `consentCycleDaysP50` is `number | null`: the instrument rule may carry no median yet.
 *  A null renders the em dash and the form still submits — there is no default cycle
 *  length to substitute, and inventing one would be inventing the date it informs. */
export type RfqInstrumentOption = { id: string; instrument: string; provider: string; region: string; dataClass: string; unit: string; minLot: string | null; consentCycleDaysP50: number | null }

export type RfqFormLabels = {
  instrument: string
  units: string
  unitsHint: string
  /** "Minimum lot:" — shown with the picked instrument's lot when it has one. */
  minLot?: string
  region: string
  dataClass: string
  transferBy: string
  consentCycle: string
  consentCycleNote: string
  window: string
  windowHint: string
  submit: string
  submitting: string
  created: string
  refusal: { label: string; rule: string; audited: string }
  refusalRule: Record<string, string>
  fallback: string
}

/** The rule the picker starts on: the preset (a rule id, or an instrument code — the
 *  workspace knows the code, the page may know the rule) when it names one on offer, else
 *  the first. */
function initialRule(instruments: RfqInstrumentOption[], preset: string | undefined): string {
  const hit = preset ? (instruments.find((i) => i.id === preset) ?? instruments.find((i) => i.instrument === preset)) : undefined
  return hit?.id ?? instruments[0]?.id ?? ''
}

export function RfqForm({
  instruments,
  labels,
  preset,
  lead,
  sheetBase,
}: {
  instruments: RfqInstrumentOption[]
  labels: RfqFormLabels
  /** The workspace's selected instrument: a rule id or an instrument code. */
  preset?: string
  /** Server-rendered content above the fields — the facts the sheet states. */
  lead?: ReactNode
  /** The workspace URL the new request's sheet opens over. On `ok` the sheet goes there — the
   *  record, and a re-read of the board and counts it just changed; a "created" line beside a
   *  stale board was the alternative (22 Sep 2026, the M2 review). */
  sheetBase?: string
}) {
  const [state, action, pending] = useActionState<MarketBuyerState, FormData>(createRfq, IDLE)
  const idBase = useId()
  // A fresh idempotency key per INTENT, not per mount: reusing one key across two distinct
  // "create an RFQ" submissions would replay the first RFQ's response for the second one.
  const idemKey = useIdempotencyKey(state)
  const router = useRouter()
  const answered = useRef<MarketBuyerState | null>(null)
  useEffect(() => {
    if (state.status !== 'ok' || answered.current === state) return
    answered.current = state
    if (state.ref) router.replace(withQuery(sheetBase ?? routes.market.root, { sheet: 'request', id: state.ref }), { scroll: false })
    else router.refresh()
  }, [state, router, sheetBase])
  /* The select is controlled for exactly one reason: the consent-cycle figure belongs to
     the instrument the buyer has picked, and it has to change with the picker. The form
     still posts `instrumentRuleId` the same way. */
  const [ruleId, setRuleId] = useState(() => initialRule(instruments, preset))
  const picked = instruments.find((i) => i.id === ruleId) ?? instruments[0] ?? null

  const refusal =
    state.status === 'refused' ? (
      <Refusal
        code={state.code}
        rule={isMarketBuyerRefusalCode(state.code) ? marketBuyerRefusalRule(state.code) : ''}
        message={labels.refusalRule[state.code]}
        auditId={state.ref}
        labels={labels.refusal}
      />
    ) : null

  /* The fields, each written once and composed in the sheet below. */
  const instrumentField = (
    <div>
      <Label htmlFor={`${idBase}-instrument`}>{labels.instrument}</Label>
      <select
        id={`${idBase}-instrument`}
        name="instrumentRuleId"
        required
        value={ruleId}
        onChange={(e) => setRuleId(e.target.value)}
        className="r h-8 w-full border border-border bg-transparent px-2.5 text-footnote transition-colors hover:border-border"
      >
        {instruments.map((i) => (
          <option key={i.id} value={i.id}>
            {i.instrument} · {i.provider} · {i.region} · {i.dataClass}
          </option>
        ))}
      </select>
    </div>
  )

  const unitsField = (
    <div>
      <Label htmlFor={`${idBase}-units`}>{labels.units}</Label>
      {/* A decimal-string field like every units input here (never type="number" — a float
          would round a decimal quantity); so the lot is stated, not enforced by the browser:
          the server refuses below it, in place. `data-min-lot` names it for the journeys. */}
      <Input
        id={`${idBase}-units`}
        name="units"
        inputMode="decimal"
        required
        aria-describedby={fieldError(state, 'units') ? `${idBase}-units-hint ${idBase}-units-error` : `${idBase}-units-hint`}
        aria-invalid={!!fieldError(state, 'units')}
        data-min-lot={picked?.minLot ?? undefined}
      />
      <p id={`${idBase}-units-hint`} className="mt-1 text-caption text-muted-foreground">
        {labels.unitsHint}
        {picked?.minLot && labels.minLot ? (
          <>
            {' '}
            {labels.minLot} <Rate v={picked.minLot} unit="count" decimals={0} /> {picked.unit}
          </>
        ) : null}
      </p>
      {fieldError(state, 'units') && (
        <p id={`${idBase}-units-error`} role="alert" className="mt-1 text-caption text-destructive">
          {fieldError(state, 'units')}
        </p>
      )}
    </div>
  )

  const scopeFields = (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <Label htmlFor={`${idBase}-region`}>{labels.region}</Label>
        <Input id={`${idBase}-region`} name="region" />
      </div>
      <div>
        <Label htmlFor={`${idBase}-dataClass`}>{labels.dataClass}</Label>
        <Input id={`${idBase}-dataClass`} name="dataClass" />
      </div>
    </div>
  )

  const cycle = picked ? <Rate v={picked.consentCycleDaysP50 === null ? null : String(picked.consentCycleDaysP50)} unit="days" decimals={0} /> : null

  const transferByField = (
    <div>
      <Label htmlFor={`${idBase}-transferBy`}>{labels.transferBy}</Label>
      <Input id={`${idBase}-transferBy`} name="transferBy" type="date" />
    </div>
  )

  const windowField = (
    <div>
      <Label htmlFor={`${idBase}-window`}>{labels.window}</Label>
      <Input id={`${idBase}-window`} name="windowHours" type="number" min={1} max={168} defaultValue={48} required />
      <p className="mt-1 text-caption text-muted-foreground">{labels.windowHint}</p>
    </div>
  )

  const formId = `${idBase}-ask`
  return (
    <>
      <form id={formId} action={action} onKeyDown={submitOnCommandEnter} className="flex flex-col gap-4 [&_[data-slot=label]]:mb-1.5 [&_[data-slot=label]]:text-footnote" data-rfq-form="">
        {lead}
        {instruments.length > 1 ? instrumentField : <input type="hidden" name="instrumentRuleId" value={ruleId} />}
        {unitsField}
        {scopeFields}
        <div>
          {transferByField}
          {picked ? (
            <p className="mt-1 mb-0 text-caption text-muted-foreground" data-consent-cycle>
              {labels.consentCycle}: {cycle}
            </p>
          ) : null}
        </div>
        {windowField}
        <input type="hidden" name="idempotencyKey" value={idemKey} />
        <div data-ticket-outcome>
          {refusal}
          {state.status === 'error' ? (
            <p role="alert" className="m-0 text-footnote text-destructive">
              {labels.fallback}
            </p>
          ) : null}
          {state.status === 'ok' ? (
            <p role="status" className="m-0 text-footnote text-foreground">
              {labels.created}
            </p>
          ) : null}
        </div>
      </form>
      {state.status === 'ok' ? null : (
        <SheetFooter>
          <div className="flex w-full items-center justify-end">
            <Button type="submit" form={formId} size="lg" disabled={pending} aria-busy={pending} data-testid="ask-submit">
              {pending ? labels.submitting : labels.submit}
            </Button>
          </div>
        </SheetFooter>
      )}
    </>
  )
}
