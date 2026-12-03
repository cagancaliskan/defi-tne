'use client'
/* The owner authority control on Settings › People (W2-L1, F1; AM-W2-16; ADR-0003 #9 amended).

   IT SHOWS ONLY SAVED STATE. A switch that flips before the server agrees shows a legal grant
   that does not exist (settings-security review W2-a). So each grant is a state word — "On · given
   by {name}, <date>" or "Off" — read from the database by the page, beside one outline button,
   "Turn on…" / "Turn off…", which opens the house `<ConfirmSubmit>` in its controlled mode. Only
   the server's answer changes the word: the action revalidates the page, and the page renders
   again from `core.member_grant`.

   THE CONFIRMATION. Giving names the person, the company and what they can do from their next
   page, and says every owner is emailed; taking away says what stays valid. The act needs a fresh
   "Confirm it's you" (SEC-011, `requireStepUp` in the action) — no password field here: the
   refusal `step_up_required` carries its own sentence and the link to /account/confirm and back
   (components/auth/refusal-copy.ts). A refusal shows its sentence and keeps the question open;
   an ok closes it.

   ONE QUESTION AT A TIME. `<AuthorityScope>` holds which control's confirmation is open, for every
   control inside it; opening one closes the other.

   Hand-written glue over the stock `Button` and the house `ConfirmSubmit`/`AuthForm`. 21st.dev
   searched (25 Sep 2026): #24436 colours the state and draws bordered rows; #28871 ships its own
   design system; #24929 paints scopes as coloured badges; #24862 puts avatars beside names;
   #25151 is a bulk-action table — each breaks a house rule (no coloured state edge, no icon beside a
   person, one primary per region), so none is installed. */
import { createContext, useCallback, useContext, useEffect, useId, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Button } from '@/components/ui/button'
import { grantAuthorityAction, revokeAuthorityAction } from '@/lib/actions/auth/members'
import type { ActionState } from './action-state'
import { AuthForm } from './auth-form'
import { StateBanner, SubmitButton } from './form-parts'
import type { RefusalLabels } from './simple-forms'

type Scope = { openKey: string | null; setOpenKey: Dispatch<SetStateAction<string | null>> }
const AuthorityScopeContext = createContext<Scope | null>(null)

/** Wrap every authority control of one page: at most one confirmation is open among them. */
export function AuthorityScope({ children }: { children: ReactNode }) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  return <AuthorityScopeContext.Provider value={{ openKey, setOpenKey }}>{children}</AuthorityScopeContext.Provider>
}

/** Whether THIS control's question is open, and a stable setter. Inside a scope, opening one
 *  closes the others; closing one never closes another's. */
function useOpen(key: string): [boolean, (open: boolean) => void] {
  const scope = useContext(AuthorityScopeContext)
  const [own, setOwn] = useState(false)
  const setOpenKey = scope?.setOpenKey
  const set = useCallback(
    (o: boolean) => {
      if (setOpenKey) setOpenKey((k) => (o ? key : k === key ? null : k))
      else setOwn(o)
    },
    [setOpenKey, key],
  )
  return [scope ? scope.openKey === key : own, set]
}

export type AuthorityControlLabels = {
  /** "Turn on…" or "Turn off…" — the trigger beside the saved state. */
  trigger: string
  confirm: { title: string; consequence: string; submit: string; cancel: string }
  submitting: string
  /** The banner's sentences, keyed by the action's codes (`authority_granted`, `already_granted` …). */
  messages: Readonly<Record<string, string>> & { fallback: string }
  refusal: RefusalLabels
}

type ControlProps = {
  locale: 'en' | 'tr'
  memberUserId: string
  authority: 'sign' | 'buy' | 'both'
  mode: 'grant' | 'revoke'
  /** The authority's name, the row's label ("Can sign for the company") — or, on a one-person
   *  account, the one sentence the page says ("Only you have access. Turn on selling and buying
   *  for yourself."). */
  name: string
  /** What it lets the person do; the trigger's description. Absent on the one-person line. */
  gloss?: string
  /** The saved state as words, and the date it was given when it is on (a server-rendered `<Stamp>`).
   *  Absent on the one-person line, whose sentence is the state. */
  state?: ReactNode
  labels: AuthorityControlLabels
  testId?: string
}

/**
 * One authority on one owner's seat: its name and what it does, its SAVED state, and the one
 * button that asks to change it. `mode` is what the button does — `grant` when the state is Off,
 * `revoke` when it is On. `authority: 'both'` is the one-person "Turn on…" (DECISIONS-SPEC J14).
 */
export function AuthorityControl(props: ControlProps) {
  const action = props.mode === 'grant' ? grantAuthorityAction : revokeAuthorityAction
  return (
    <AuthForm action={action} locale={props.locale} hidden={{ memberUserId: props.memberUserId, authority: props.authority }}>
      {(result) => <AuthorityRow {...props} result={result} />}
    </AuthForm>
  )
}

function AuthorityRow({ memberUserId, authority, mode, name, gloss, state, labels, testId, result }: ControlProps & { result: ActionState }) {
  const glossId = useId()
  const [open, setOpen] = useOpen(`${memberUserId}:${authority}`)
  // An ok closes the question (the page re-renders with the new saved state); a refusal keeps it.
  useEffect(() => {
    if (result.status === 'ok') setOpen(false)
  }, [result, setOpen])
  return (
    <div data-authority={authority} data-authority-mode={mode} className="border-b border-border py-2.5 last:border-b-0">
      <StateBanner state={result} messages={labels.messages} refusalLabels={labels.refusal} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="m-0 text-body font-medium text-foreground">{name}</p>
          {gloss ? <p id={glossId} className="m-0 max-w-[60ch] text-footnote text-muted-foreground">{gloss}</p> : null}
        </div>
        <div className="flex items-center gap-3">
          {state ? (
            <span data-authority-state={mode === 'revoke' ? 'on' : 'off'} className="text-footnote text-muted-foreground">
              {state}
            </span>
          ) : null}
          {open ? null : (
            <Button type="button" variant="outline" size="sm" aria-describedby={gloss ? glossId : undefined} data-testid={testId} onClick={() => setOpen(true)}>
              {labels.trigger}
            </Button>
          )}
        </div>
      </div>
      <div className={open ? 'mt-2' : undefined}>
        <ConfirmSubmit
          open={open}
          onCancel={() => setOpen(false)}
          tone={mode === 'revoke' ? 'critical' : 'default'}
          labels={{ title: labels.confirm.title, consequence: labels.confirm.consequence, trigger: labels.trigger, cancel: labels.confirm.cancel }}
        >
          <SubmitButton label={labels.confirm.submit} pendingLabel={labels.submitting} full={false} />
        </ConfirmSubmit>
      </div>
    </div>
  )
}
