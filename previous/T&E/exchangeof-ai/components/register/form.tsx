/* The client half of every Register form: `useActionState` over a `RegisterState`, the
   client-minted idempotency key (Invariant 23 — the key must survive a lost response, so
   the server cannot mint it), the locale, and the banner that tells a refusal from an error
   (product.md §0: REF is not ERR). Mirrors P2's `components/auth/auth-form.tsx`, with this
   area's refusal catalogue. Progressive enhancement: a `<form action>` posts without JS. */
'use client'

import { useActionState, useState, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'

import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { Refusal } from '@/components/app/refusal'
import { Button } from '@/components/ui/button'
import { IDLE, type RegisterState } from './action-state'
import { isRegisterRefusalCode, registerRefusalRule } from './refusals'

export type RegisterAction = (prev: RegisterState, form: FormData) => Promise<RegisterState>

export type BannerLabels = {
  /** Keyed by an `ok` / `error` code or a refusal code. */
  messages: Readonly<Record<string, string>>
  fallback: string
  refusal: { label: string; rule: string; audited: string }
  /** The sentence over the rejected-field list, and the link to the first of them. */
  invalid: { lede: string; jump: string }
  /** The one next step a refusal offers, by code, built on the SERVER with its href — so this
   *  client banner needs no translator and no pathname. SEC-011: the page that can meet
   *  `step_up_required` passes "Confirm it's you" → /account/confirm?next=<this page>
   *  (components/auth/refusal-copy.ts `stepUpHref(herePath(locale, path))`). */
  remedies?: Readonly<Record<string, { label: string; href: string }>>
}

export function RegisterForm({
  action,
  locale,
  hidden,
  children,
  className,
  encType,
}: {
  action: RegisterAction
  locale: 'en' | 'tr'
  hidden?: Readonly<Record<string, string>>
  children: (state: RegisterState) => ReactNode
  className?: string
  encType?: 'multipart/form-data'
}) {
  const [state, formAction] = useActionState(action, IDLE)
  const [idempotencyKey, setKey] = useState(() => crypto.randomUUID())
  const [lastState, setLastState] = useState(state)
  // A settled response is the end of one intent; the next submit is a new intent with a new
  // key. (A double click before the response arrives replays under the same key.)
  if (state !== lastState) {
    setLastState(state)
    if (state.status !== 'idle') setKey(crypto.randomUUID())
  }
  return (
    <form action={formAction} className={className} encType={encType} noValidate>
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="locale" value={locale} />
      {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      {children(state)}
    </form>
  )
}

export function Submit({ label, pendingLabel, variant = 'default', size = 'default' }: { label: string; pendingLabel: string; variant?: 'default' | 'outline' | 'secondary' | 'ghost'; size?: 'default' | 'sm' | 'lg' }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant={variant} size={size} disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : label}
    </Button>
  )
}

export function Banner({
  state,
  labels,
  fieldNames,
  anchors,
}: {
  state: RegisterState
  labels: BannerLabels
  /** Form field name → the label the reader saw over it. Without it the banner has only
   *  the name, which is the machine's word for the field and not the reader's. */
  fieldNames?: Readonly<Record<string, string>>
  /** Form field name → the id of its control, for the jump link. */
  anchors?: Readonly<Record<string, string>>
}) {
  if (state.status === 'idle') return null
  /* `invalid` used to fall through to null with `idle`, so a rejected save rendered NOTHING
     here: on the terms form — five sections and a page/quote row per term — zod could refuse
     `endsOn` and the page looked exactly as it had before the click. It now names the fields
     it refused, in their own labels, and links to the first one it has an anchor for. The
     reason for each stays beside its control, where the correction is made. */
  if (state.status === 'invalid') {
    const names = Object.keys(state.fields)
    if (names.length === 0) return null
    const first = names.find((n) => anchors?.[n])
    return (
      <div role="alert" className="r mb-4 border border-border px-3 py-2 text-footnote text-destructive">
        <p className="m-0">{labels.invalid.lede}</p>
        <ul className="m-0 mt-1 list-disc pl-5">
          {names.map((n) => (
            <li key={n}>{fieldNames?.[n] ?? n}</li>
          ))}
        </ul>
        {first ? (
          <p className="m-0 mt-2">
            <InlineLink native href={`#${anchors![first]}`} arrow="↓">
              {labels.invalid.jump}
            </InlineLink>
          </p>
        ) : null}
      </div>
    )
  }
  if (state.status === 'refused') {
    const code = state.code
    return (
      <div className="mb-4">
        <Refusal
          code={code}
          rule={isRegisterRefusalCode(code) ? registerRefusalRule(code) : code}
          message={labels.messages[code]}
          fallback={labels.fallback}
          auditId={state.ref}
          action={labels.remedies?.[code]}
          labels={labels.refusal}
        />
      </div>
    )
  }
  const okTone = state.status === 'ok'
  const text = (state.code ? labels.messages[state.code] : undefined) ?? labels.fallback
  /* The sentence says what happened; the audit reference is quoted, never read, so it sits in
     the same "Details" fold a refusal uses (Wave 1 quiet pass). */
  return (
    <div role={okTone ? 'status' : 'alert'} className={`r mb-4 border px-3 py-2 text-footnote border-border ${okTone ? 'text-foreground' : 'text-destructive'}`}>
      <p className="m-0">{text}</p>
      {state.ref ? (
        <Fold summary={labels.refusal.label} className="mt-1 text-caption text-muted-foreground">
          <code className="break-all">{state.ref}</code>
        </Fold>
      ) : null}
    </div>
  )
}

export function FieldError({ state, name }: { state: RegisterState; name: string }) {
  if (state.status !== 'invalid' || !state.fields[name]) return null
  return (
    <p role="alert" className="m-0 mt-1 text-caption text-destructive">
      {state.fields[name]}
    </p>
  )
}

/** One labelled control with an optional hint ("unknown, not a guess" lives here, 16 §4.4). */
export function Labelled({ id, label, hint, children, wide }: { id: string; label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`mb-4 ${wide ? 'sm:col-span-2' : ''}`}>
      <label htmlFor={id} className="mb-1.5 block text-footnote text-foreground">
        {label}
      </label>
      {children}
      {hint ? <p className="m-0 mt-1 text-caption text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export const inputClass =
  'r h-8 w-full border border-border bg-transparent px-2 text-footnote text-foreground transition-colors outline-none hover:border-border focus-visible:border-primary'
export const textareaClass =
  'r min-h-16 w-full border border-border bg-transparent px-2 py-1.5 text-footnote text-foreground transition-colors outline-none hover:border-border focus-visible:border-primary'
