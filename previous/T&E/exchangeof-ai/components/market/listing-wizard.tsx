/* The seller side's form primitives (product.md §4: every act a Server Action), and the
   delivery-start tripwire.

   MarketForm / MarketSubmit / MarketBanner: the action state, the client-minted
   idempotency key (Invariant 23 — the key must survive a lost response, so the server
   cannot mint it) and the navigation an `ok` state asks for. A Server Action cannot
   `redirect()` through the guard (its try/catch would turn the redirect into an error), so
   an `ok` state carries `next` and the form follows it. A refusal renders as REF with its
   code, corpus rule and audit id — never as an error.

   THE LEGAL ACT (X1, AM-W2-10). A form that signs something — since Round 3 · Stage 4 the one
   Sell form, which signs the declaration and the offer (and an amber price's low-price
   statement) with one tick (components/market/sell-flow.tsx `SellForm`) — ends
   "Signing as {name}, …" · the tick · the button, in that order. The button is NEVER disabled:
   an unticked press keeps the form from posting, says "Tick the box to sign." at the box in
   destructive ink and moves focus there (`MarketForm tick`). Without JavaScript the server's
   own `confirm: z.literal('on')` answers the same sentence at the same place. The box has no
   red ring: the words beside it carry the error (no coloured edges; CONTROL_EDGES is empty).

   Controls: shadcn Input / Textarea / Label / Button from components/ui. The yes/no
   questions are native radio inputs so every answer posts with JavaScript off; 21st.dev
   was searched (radio group, segmented control, choicebox — ids 753, 23552, 1708, 17930):
   the segmented control animates a sliding thumb and the choicebox is a card section, both
   rejected by the de-branding gate; the native-radio-in-a-form pattern of id 17930 is the
   one kept, written here in tokens.

   W2-L4 removed the one-button step forms (commitment, slice, attestation, corridor, probe
   receipt, screen, precheck), and Round 3 · Stage 4 the last two (the low-price statement and
   the transfer terms): every one is a sub-step of `sellAction` now
   (lib/actions/market-seller/wizard.ts). */
'use client'

import { useActionState, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'

import { Refusal } from '@/components/app/refusal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRouter } from '@/i18n/navigation'
import { isMarketSellerRefusalCode, marketRefusalRule } from '@/lib/actions/market-seller/refusals'
import { IDLE, type MarketActionState } from '@/lib/actions/market-seller/state'
import { requestDeliveryStartAction } from '@/lib/actions/market-seller/wizard'

export type MarketAction = (prev: MarketActionState, form: FormData) => Promise<MarketActionState>

export type BannerLabels = {
  /** code → sentence, for refusals and ok/error codes the page wants to name. */
  messages: Readonly<Record<string, string>>
  fallback: string
  refusal: { label: string; rule: string; audited: string }
  /** The sentence a missed confirmation tick gets, beside the box. See <Confirm>. */
  confirmRequired: string
}

/** What a form tells its children besides the action state. */
/** `formId`: the form's own id, for a button drawn outside it — a sheet's footer (<SheetFooter>,
 *  a portal) — which names its form with `form=` (Round 4 · polish §1.9). */
export type FormExtras = { tickMissing: boolean; formId: string }

export function MarketForm({
  action,
  hidden,
  children,
  className,
  testId,
  tick,
}: {
  action: MarketAction
  hidden?: Readonly<Record<string, string>>
  children: (state: MarketActionState, extras: FormExtras) => ReactNode
  className?: string
  testId?: string
  /** The name of a confirmation box this form must not post without (a legal act, X1): an
   *  unticked press stops here, marks the box and moves focus to it. */
  tick?: string
}) {
  const [state, formAction] = useActionState(action, IDLE)
  const id = useId()
  const [idempotencyKey, setKey] = useState(() => crypto.randomUUID())
  const [answered, setAnswered] = useState<MarketActionState>(state)
  const [tickMissing, setTickMissing] = useState(false)
  const router = useRouter()

  // A refusal or an error ends this intent; the next submit is a new one with a new key.
  // Adjusted while rendering (react.dev "storing information from previous renders"), not in
  // an effect, so the form never renders once with the spent key.
  if (state !== answered) {
    setAnswered(state)
    if (state.status !== 'idle') setKey(crypto.randomUUID())
  }

  useEffect(() => {
    if (state.status === 'ok') {
      if (state.next) router.push(state.next)
      else router.refresh()
    }
    // A refusal may have moved the listing (a `rejected` exit): re-read the server view.
    if (state.status === 'refused') router.refresh()
  }, [state, router])

  const onSubmit = tick
    ? (e: FormEvent<HTMLFormElement>) => {
        const box = e.currentTarget.elements.namedItem(tick)
        if (box instanceof HTMLInputElement && !box.checked) {
          e.preventDefault()
          setTickMissing(true)
          box.focus()
          return
        }
        setTickMissing(false)
      }
    : undefined

  return (
    <form action={formAction} onSubmit={onSubmit} id={id} noValidate className={className} data-testid={testId}>
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      {children(state, { tickMissing, formId: id })}
    </form>
  )
}

export function MarketSubmit({
  label,
  pendingLabel,
  variant = 'default',
  size,
  testId,
  keepEnabled = false,
  form,
}: {
  label: string
  pendingLabel: string
  variant?: 'default' | 'outline' | 'secondary'
  size?: 'default' | 'lg'
  testId?: string
  /** A legal act's button is never disabled (X1): pending shows in its label and `aria-busy`. */
  keepEnabled?: boolean
  /** The form it submits when it is drawn outside it (a sheet's footer): `FormExtras.formId`. A
   *  portal keeps the React tree, so `useFormStatus` still reads that form's pending state. */
  form?: string
}) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" form={form} variant={variant} size={size} disabled={keepEnabled ? undefined : pending} aria-busy={pending} data-testid={testId}>
      {pending ? pendingLabel : label}
    </Button>
  )
}

export function MarketBanner({ state, labels }: { state: MarketActionState; labels: BannerLabels }) {
  if (state.status === 'idle') return null
  if (state.status === 'invalid') {
    /* The bulleted list of raw field NAMES that used to sit here is gone. A seller who
       missed the confirm tick was shown a monospace `confirm` sixty pixels above the
       unmarked checkbox itself and left to work out the connection; the zod message behind
       the key is a developer string ("decimal", "units") and printing that instead is no
       better. Each field marks itself now — <FieldBlock error> and <Confirm error> — so
       this says only that something needs attention, and the reader's eye goes to the
       field rather than to a glossary. */
    return (
      <div role="alert" className="r mb-4 border border-border px-3 py-2 text-footnote text-destructive">
        {labels.messages.invalid ?? labels.fallback}
      </div>
    )
  }
  if (state.status === 'refused') {
    const code = state.code
    return (
      <div className="mb-4" data-testid="refusal" data-code={code}>
        <Refusal
          code={code}
          rule={isMarketSellerRefusalCode(code) ? marketRefusalRule(code) : code}
          message={labels.messages[code] ?? labels.fallback}
          auditId={state.ref}
          labels={labels.refusal}
        />
        {/* No `state.detail` under it: that is the operation's note for the audit row, in
            English whatever the locale and often a code itself. The sentence above is the
            code's; the code, its rule and the audit id are in the refusal's Details fold. */}
      </div>
    )
  }
  /* Red ink on a neutral hairline — never a red edge (founder, 23 Sep 2026). */
  const tone = state.status === 'ok' ? 'var(--foreground)' : 'var(--destructive)'
  const text = (state.code ? labels.messages[state.code] : undefined) ?? (state.status === 'ok' ? labels.messages.ok : undefined) ?? labels.fallback
  return (
    <div role={state.status === 'ok' ? 'status' : 'alert'} className="r mb-4 border border-border px-3 py-2 text-footnote" style={{ color: tone }} data-testid={`state-${state.status}`}>
      {text}
      {state.ref ? (
        <>
          {' '}
          <code className="text-muted-foreground">{state.ref}</code>
        </>
      ) : null}
    </div>
  )
}


/* ── small controls ──────────────────────────────────────────────────────────────────── */

export function FieldBlock({ id, label, hint, error, children }: { id: string; label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className="mb-4">
      <Label htmlFor={id} className="mb-1.5 text-footnote text-foreground">
        {label}
      </Label>
      {children}
      {hint ? <p className="m-0 mt-1 text-caption text-muted-foreground">{hint}</p> : null}
      {error ? (
        <p role="alert" className="m-0 mt-1 text-caption text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function YesNo({ name, question, yes, no, defaultValue, testId }: { name: string; question: string; yes: string; no: string; defaultValue?: 'yes' | 'no'; testId?: string }) {
  return (
    <fieldset className="mb-3 border-0 p-0" data-testid={testId ?? `q-${name}`}>
      <legend className="mb-1 text-footnote text-foreground">{question}</legend>
      <div className="flex gap-4 text-footnote">
        <label className="flex items-center gap-1.5">
          <input type="radio" name={name} value="yes" defaultChecked={defaultValue === 'yes'} required className="size-4 shrink-0 accent-primary" />
          {yes}
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" name={name} value="no" defaultChecked={defaultValue === 'no'} className="size-4 shrink-0 accent-primary" />
          {no}
        </label>
      </div>
    </fieldset>
  )
}

/* The confirmation tick. It is MANDATORY in four server schemas (`confirm: z.literal('on')`
   on the declaration, the distress attestation, the schedule signature and the quote), and
   it used to carry no `required`, no mark and no error: an unticked box came back as a
   bulleted `confirm` in a banner above, with the box itself unchanged sixty pixels below.
   `error` is the field's own sentence, rendered beside the box in destructive INK — the box
   itself gets no coloured ring (AM-W2-10: a coloured edge is never the carrier). `required`
   is the semantic (every form here is `noValidate`, so the browser does not enforce it — it
   is what an assistive technology reads). */
export function Confirm({ name = 'confirm', label, error, testId }: { name?: string; label: string; error?: string; testId?: string }) {
  const errorId = useId()
  return (
    <div className="mb-4">
      <label className="flex items-start gap-2 text-footnote">
        <input
          type="checkbox"
          name={name}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="size-4 shrink-0 mt-0.5 accent-primary"
          data-testid={testId ?? 'confirm'}
        />
        <span>{label}</span>
      </label>
      {error ? (
        <p id={errorId} role="alert" className="m-0 mt-1 ml-6 text-caption text-destructive" data-tick-first>
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** The `confirm` field's error for this action state, or undefined. */
export function confirmError(state: MarketActionState, labels: BannerLabels, name = 'confirm'): string | undefined {
  return state.status === 'invalid' && state.fields[name] ? labels.confirmRequired : undefined
}

/** The end of a legal act (X1): "Signing as …", the tick, the one button, in that order. The
 *  button sits in `[data-page-actions]` — the screen's one filled button. */
export function ActFooter({
  signingAs,
  confirm,
  tickFirst,
  state,
  extras,
  submit,
  submitting,
  confirmTestId,
  submitTestId,
}: {
  signingAs: string
  confirm: string
  /** "Tick the box to sign." */
  tickFirst: string
  state: MarketActionState
  extras: FormExtras
  submit: string
  submitting: string
  confirmTestId: string
  submitTestId: string
}) {
  const missing = extras.tickMissing || (state.status === 'invalid' && Boolean(state.fields.confirm))
  return (
    <>
      <p className="m-0 mb-3 text-footnote text-muted-foreground" data-signing-as>
        {signingAs}
      </p>
      <Confirm label={confirm} error={missing ? tickFirst : undefined} testId={confirmTestId} />
      <div data-page-actions className="sticky bottom-0 -mx-4 border-t border-border bg-background px-4 py-3">
        <MarketSubmit label={submit} pendingLabel={submitting} size="lg" keepEnabled testId={submitTestId} />
      </div>
    </>
  )
}

type FormLabels = { submit: string; submitting: string; banner: BannerLabels }

/* THE CONSEQUENCE LINE (22 Sep 2026, plan §5). A price far below the market ends the offer on
   its own answer and counts toward the sanction ladder, and the reader used to learn that only
   from the refusal. One plain sentence, directly above the button, before they commit. Not a
   dialog and not a warning colour: it is a fact about the step, not an alarm. */
export function Consequence({ text }: { text?: string }) {
  if (!text) return null
  return (
    <p className="m-0 mb-3 text-footnote text-muted-foreground" data-consequence>
      {text}
    </p>
  )
}

/* ── the refused control: a delivery start date (20 §10 tripwire; Invariant 4) ───────── */

export function DeliveryStartControl({ listingId, labels }: { listingId?: string; labels: FormLabels & { question: string; hint: string; tripwire: string } }) {
  return (
    <MarketForm action={requestDeliveryStartAction} hidden={listingId ? { listingId } : undefined} testId="delivery-start" className="mt-6">
      {(state) => (
        <>
          <FieldBlock id="requestedOn" label={labels.question} hint={labels.hint}>
            <Input id="requestedOn" name="requestedOn" type="date" className="max-w-[200px]" data-testid="requested-on" />
          </FieldBlock>
          <MarketBanner state={state} labels={labels.banner} />
          {state.status === 'refused' ? (
            <blockquote className="m-0 mb-3 rounded-md bg-muted px-3 py-2 text-footnote text-foreground" data-testid="tripwire-text">
              {labels.tripwire}
            </blockquote>
          ) : null}
          <MarketSubmit label={labels.submit} pendingLabel={labels.submitting} variant="outline" testId="submit-delivery-start" />
        </>
      )}
    </MarketForm>
  )
}
