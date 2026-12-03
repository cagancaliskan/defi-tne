/* <IndexActionForm> — the client half of every index form.

   One component, because every index action has the same four needs and a page should only
   describe its fields: `useActionState`, a client-minted idempotency key (Invariant 23 — the
   key must survive a lost response, so the server cannot mint it), the refusal/error banner
   with the corpus rule, and hidden subject ids. Fields are plain data so a server page can
   declare them; the controls are P2's `Field`/`SelectField` over components/ui.

   After `ok` the form re-keys itself (a new intent gets a new key) and the page is refreshed
   through the router so the server-rendered tables show the new row.

   WORDS FIRST (Wave 1 quiet pass, 24 Sep 2026). The `error` and `ok` lines lead with their
   sentence; the outcome code and the audit reference sit in a closed Details fold (<Fold>,
   native `<details>`, still in the markup). `data-index-ok` keeps the code on the element, so
   a page, a test or the journey reads the outcome structurally, never off the screen. */
'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { ConfirmSubmit, type ConfirmLabels } from '@/components/app/confirm-submit'
import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { SheetFooter } from '@/components/app/route-sheet'
import { Field, FieldFrame, SelectField } from '@/components/auth/field'
import { herePath, stepUpHref } from '@/components/auth/refusal-copy'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { usePathname, useRouter } from '@/i18n/navigation'
import { IDLE, type IndexActionState } from './action-state'
import { indexRefusalRule } from './refusals'

export type IndexAction = (prev: IndexActionState, form: FormData) => Promise<IndexActionState>

export type FormFieldSpec =
  | { kind: 'text' | 'date'; name: string; label: string; hint?: string; required?: boolean; defaultValue?: string; placeholder?: string }
  | { kind: 'textarea'; name: string; label: string; hint?: string; required?: boolean; defaultValue?: string; rows?: number }
  | { kind: 'select'; name: string; label: string; hint?: string; required?: boolean; defaultValue?: string; options: { value: string; label: string }[] }
  | { kind: 'checkbox'; name: string; label: string; hint?: string; required?: boolean }

export type IndexFormLabels = {
  submit: string
  submitting: string
  done: string
  fallback: string
  refusal: { label: string; rule: string; audited: string }
  /** Sentences keyed by refusal code; missing codes fall back to the DB detail. */
  refusals: Record<string, string>
}

export function IndexActionForm({
  action,
  hidden,
  fields = [],
  labels,
  variant = 'default',
  size = 'sm',
  tone = 'default',
  id,
  confirm,
  docked = false,
  children,
}: {
  action: IndexAction
  hidden?: Record<string, string>
  fields?: FormFieldSpec[]
  labels: IndexFormLabels
  /** The submit's look when the form commits in one press. With `confirm` the real submit is
   *  always `default`: the dark button means "this happens now" (debt #41, 24 Sep 2026). */
  variant?: 'default' | 'outline' | 'secondary'
  /** `sm` (h-7) is for a button inside a row or a toolbar; a page's own act (a PageHeader action, a
   *  sheet's footer) is `default` (h-8) — Round 4 · polish §1.8. */
  size?: 'default' | 'sm'
  /** The confirmation's tone: `critical` for a suspension or anything else that cannot be
   *  undone. The red lives in the trigger, the mark and the words. */
  tone?: 'critical' | 'default'
  id: string
  /* An action whose name promises permanence — suspend, return to the desk — asks once
     before it commits, and says what cannot be undone. <ConfirmSubmit> reveals the real
     submit INSIDE this form rather than portalling it, so the confirmation costs the form
     nothing: no id to thread, and with JavaScript off the step simply is not there. */
  confirm?: ConfirmLabels
  /* THE ACT IN THE SHEET'S FOOTER (Round 4 · Part 2 · FIX, S38, 12 Oct 2026). A form that is a flow
     sheet's whole body draws its submit in the sheet's footer strip (<SheetFooter>, a portal into
     `[data-sheet-footer]` of a <RouteSheet footerSlot>), naming the form with `form=`, so the one
     filled button never scrolls away. Only then does the form carry a DOM id
     (`index-form-<id>`): the same `id` may repeat down a page of rows. Ignored with `confirm`, whose
     real submit must stay inside the form. Outside a sheet with a footer it draws in place. */
  docked?: boolean
  /** Controls drawn after `fields` and before the submit — a form's own composite fields (the
   *  Propose sheet's parameters, components/index/method-params-fields.tsx). */
  children?: ReactNode
}) {
  const [state, formAction, pending] = useActionState(action, IDLE)
  const [key, setKey] = useState(() => crypto.randomUUID())
  const router = useRouter()
  const handled = useRef<IndexActionState | null>(null)

  useEffect(() => {
    if (state.status === 'ok' && handled.current !== state) {
      handled.current = state
      setKey(crypto.randomUUID())
      router.refresh()
    }
  }, [state, router])

  const fieldError = (name: string) => (state.status === 'invalid' ? state.fields[name] : undefined)

  const dock = docked && !confirm
  const formDomId = dock ? `index-form-${id}` : undefined

  const submit = (look: 'default' | 'outline' | 'secondary') => (
    <Button type="submit" form={formDomId} variant={look} size={size} disabled={pending} aria-busy={pending}>
      {pending ? labels.submitting : labels.submit}
    </Button>
  )

  return (
    <form action={formAction} onSubmit={refuseUnreadable} noValidate id={formDomId} data-index-form={id} className="m-0">
      <input type="hidden" name="idempotencyKey" value={key} />
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}

      {state.status === 'refused' ? (
        <div className="mb-3">
          {state.code === 'step_up_required' ? (
            <StepUpRefusal code={state.code} auditId={state.ref} labels={labels} />
          ) : (
            <Refusal code={state.code} rule={indexRefusalRule(state.code)} message={labels.refusals[state.code]} fallback={labels.fallback} auditId={state.ref} labels={labels.refusal} />
          )}
        </div>
      ) : null}
      {state.status === 'error' ? (
        <div role="alert" className="r mb-3 border border-border px-3 py-2 text-footnote text-destructive">
          <p className="m-0">{labels.fallback}</p>
          <Fold summary={labels.refusal.label} className="mt-1 text-caption text-muted-foreground">
            <code>{state.code}</code>
            {state.ref ? (
              <>
                {' · '}
                <code>{state.ref}</code>
              </>
            ) : null}
          </Fold>
        </div>
      ) : null}
      {state.status === 'ok' ? (
        <div role="status" data-index-ok={state.code ?? 'ok'} className="r mb-3 border border-border px-3 py-2 text-footnote text-foreground">
          <p className="m-0">{labels.done}</p>
          {state.code ? (
            <Fold summary={labels.refusal.label} className="mt-1 text-caption text-muted-foreground">
              <code>{state.code}</code>
            </Fold>
          ) : null}
        </div>
      ) : null}

      {fields.map((f) => {
        const fid = `${id}-${f.name}`
        if (f.kind === 'select') {
          return <SelectField key={f.name} id={fid} name={f.name} label={f.label} hint={f.hint} required={f.required} defaultValue={f.defaultValue} options={f.options} error={fieldError(f.name)} />
        }
        if (f.kind === 'textarea') {
          return (
            <FieldFrame key={f.name} id={fid} label={f.label} hint={f.hint} required={f.required} error={fieldError(f.name)}>
              <Textarea id={fid} name={f.name} defaultValue={f.defaultValue} rows={f.rows ?? 4} aria-invalid={fieldError(f.name) ? true : undefined} className="r text-footnote" />
            </FieldFrame>
          )
        }
        if (f.kind === 'checkbox') {
          return (
            <div key={f.name} className="mb-3 flex items-start gap-2">
              <input id={fid} type="checkbox" name={f.name} className="size-4 shrink-0 mt-1" aria-invalid={fieldError(f.name) ? true : undefined} />
              <label htmlFor={fid} className="text-footnote">
                {f.label}
                {f.hint ? <span className="block text-caption text-muted-foreground">{f.hint}</span> : null}
                {fieldError(f.name) ? <span role="alert" className="block text-caption text-destructive">{fieldError(f.name)}</span> : null}
              </label>
            </div>
          )
        }
        if (f.kind === 'date') {
          return (
            <FieldFrame key={f.name} id={fid} label={f.label} hint={f.hint} required={f.required} error={fieldError(f.name)}>
              <Input id={fid} name={f.name} type="date" defaultValue={f.defaultValue} aria-invalid={fieldError(f.name) ? true : undefined} />
            </FieldFrame>
          )
        }
        return <Field key={f.name} id={fid} name={f.name} label={f.label} hint={f.hint} required={f.required} defaultValue={f.defaultValue} placeholder={f.placeholder} error={fieldError(f.name)} />
      })}

      {children}

      {confirm ? (
        <ConfirmSubmit labels={confirm} tone={tone}>
          {submit('default')}
        </ConfirmSubmit>
      ) : dock ? (
        <SheetFooter>{submit(variant)}</SheetFooter>
      ) : (
        submit(variant)
      )}
    </form>
  )
}

/* `step_up_required` (SECURITY-R1 SEC-011; approving a restore asks for it): the sentence, and
   the one next step — "Confirm it's you" at /account/confirm, sent back to THIS page to submit
   again. The href is components/auth/refusal-copy.ts's, built from the page the reader is on;
   the label is `auth.remedy.confirm`, from the `auth` catalogue that reaches the browser whole
   (i18n/client-messages.ts), because the index pages build this form's labels in
   components/index/index-frame.tsx, which is not this file's to change. Its own component, so
   the translator and the pathname are asked for only when this refusal is on screen. */
/* A composite field that cannot read what was typed (the Propose sheet's parameters) marks its
   control `data-blocks-submit`. Submitting then goes nowhere: the fold that holds the control opens
   and the control takes focus, where its own sentence already stands. */
function refuseUnreadable(e: FormEvent<HTMLFormElement>) {
  const bad = e.currentTarget.querySelector<HTMLElement>('[data-blocks-submit]')
  if (!bad) return
  e.preventDefault()
  for (let d = bad.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true
  bad.focus()
}

function StepUpRefusal({ code, auditId, labels }: { code: string; auditId?: string; labels: IndexFormLabels }) {
  const t = useTranslations('auth')
  const here = herePath(useLocale(), usePathname())
  return (
    <Refusal
      code={code}
      rule={indexRefusalRule(code)}
      message={labels.refusals[code]}
      fallback={labels.fallback}
      auditId={auditId}
      action={{ label: t('remedy.confirm'), href: stepUpHref(here) }}
      labels={labels.refusal}
    />
  )
}
