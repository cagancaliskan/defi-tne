/* <FollowSwitch> and <CapacityGotIt> — "capacities I want" (Round 3 · Stage 6, lane C; 0915).

   <FollowSwitch side="buy">   "Tell me when this is offered" — in the capacity region's facts line,
                               for a seat that buys at Buy verification or above
                               (app/[locale]/(customer)/market/_regions/capacity.tsx)
   <FollowSwitch side="sell">  "Tell me when this is requested" — one per open instrument in the
                               seller's "Capacities you follow" sheet (market/_sheets/follow.tsx)
   <CapacityGotIt>             "Got it" on the bell's and Home's capacity row
                               (components/app/work-rows.tsx): the row goes until the next notice

   ONE PERSON'S OWN SWITCH, the pattern of components/register/digest-switch.tsx. A switch acts at
   once (no Save button): the press writes `on` / `off` into the hidden field and submits in the
   same event, the switch is busy and still until the answer comes, and then a short status line
   says "Saved." — never a toast. A refusal (`instrument_not_open`, `tier_required`, an
   impersonated session) puts the switch back where the server has it and says the refusal's one
   sentence. Only a press is a change: React resets a form after its action returns, and the stock
   Switch answers that reset through `onCheckedChange` — read as a press, it would post the old
   value straight after the new one (digest-switch.tsx has the long form).

   21st.dev (searched 10 Oct 2026, "follow toggle notify me switch" and "watchlist switch settings
   row"): #29793 Switch List Card, pulled and read — PATTERN ONLY. Its payload ships its own card,
   label, separator and switch primitives and would overwrite components/ui/** (rule 16); #26523
   Notification Settings Field is the row DigestSwitch already follows; #22252 Market Watchlist is
   a price table with an accent rail (a coloured edge — banned). So: the stock `Switch` and `Label`,
   unmodified, label first and the switch after it. "Got it" is the stock ghost `Button`. */
'use client'

import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useRouter } from '@/i18n/navigation'
// Types only: the guard module reaches the database, and this file is a client island.
import type { WantState } from '@/lib/actions/market/guard'
import { capacitySeenAction, followOfferedAction, followRequestedAction } from '@/lib/actions/market/wants'
import { useIdempotencyKey } from './idempotency'

const WANT_IDLE: WantState = { status: 'idle' }

export type FollowLabels = {
  /** "Tell me when this is offered" | "Tell me when this is requested". */
  label: string
  saved: string
  /** Keyed by refusal code; `fallback` for anything else that went wrong. */
  refused: Readonly<Record<string, string>>
  fallback: string
}

/** The one sentence a failed answer says: the refusal's own, else the fallback. */
function failure(state: WantState, labels: { refused: Readonly<Record<string, string>>; fallback: string }): string | null {
  if (state.status === 'refused') return labels.refused[state.code] ?? labels.fallback
  if (state.status === 'error' || state.status === 'invalid') return labels.fallback
  return null
}

export function FollowSwitch({
  side,
  instrument,
  following,
  labels,
  compact = false,
}: {
  side: 'buy' | 'sell'
  instrument: string
  /** The server's answer: this person's own row exists. */
  following: boolean
  labels: FollowLabels
  /** In a sentence's facts line: the label in the line's muted 13px. */
  compact?: boolean
}) {
  const [state, formAction] = useActionState(side === 'buy' ? followOfferedAction : followRequestedAction, WANT_IDLE)
  const key = useIdempotencyKey(state)
  return (
    <form action={formAction} className="inline-flex flex-col items-start gap-1" data-follow-switch={side} data-follow-instrument={instrument}>
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="instrument" value={instrument} />
      <FollowBody state={state} following={following} labels={labels} compact={compact} />
    </form>
  )
}

function FollowBody({ state, following, labels, compact }: { state: WantState; following: boolean; labels: FollowLabels; compact: boolean }) {
  const id = useId()
  const { pending } = useFormStatus()
  const input = useRef<HTMLInputElement>(null)
  const pressed = useRef(false)
  /* What the switch shows: the server's value until the reader presses it, then what they asked
     for. A refused or failed save puts it back to the last value the server holds. */
  const [want, setWant] = useState(following)
  const [held, setHeld] = useState(following)
  const [seen, setSeen] = useState(state)
  if (state !== seen) {
    setSeen(state)
    if (state.status === 'ok') setHeld(want)
    else if (state.status !== 'idle') setWant(held)
  }
  const said = failure(state, labels)
  return (
    <>
      {/* Uncontrolled: the press writes the new value into it and submits in the same event. */}
      <input ref={input} type="hidden" name="on" defaultValue={following ? 'on' : 'off'} />
      <span className="inline-flex items-center gap-2">
        <Label htmlFor={id} className={compact ? 'text-footnote font-normal text-muted-foreground' : undefined}>
          {labels.label}
        </Label>
        <Switch
          id={id}
          checked={want}
          disabled={pending}
          aria-busy={pending || undefined}
          data-following={want ? 'on' : 'off'}
          onClick={() => {
            pressed.current = true
          }}
          onCheckedChange={(next) => {
            if (!pressed.current) return
            pressed.current = false
            setWant(next)
            const field = input.current
            if (!field) return
            field.value = next ? 'on' : 'off'
            field.form?.requestSubmit()
          }}
        />
      </span>
      {state.status === 'ok' && !pending ? (
        <span role="status" className="text-caption text-muted-foreground" data-follow-saved="">
          {labels.saved}
        </span>
      ) : null}
      {said ? (
        <span role="alert" className="max-w-[28rem] text-caption text-muted-foreground" data-follow-refused={state.status === 'refused' ? state.code : state.status}>
          {said}
        </span>
      ) : null}
    </>
  )
}

/** "Got it" on a capacity row: stamps `seen_at`, then re-renders the page so the row and the
 *  bell's count go with it. Always ghost — dismissing is not the work. */
export function CapacityGotIt({ wantId, labels }: { wantId: string; labels: { label: string; pending: string; refused: Readonly<Record<string, string>>; fallback: string } }) {
  const [state, formAction] = useActionState(capacitySeenAction, WANT_IDLE)
  const key = useIdempotencyKey(state)
  const said = failure(state, labels)
  return (
    <form action={formAction} className="inline-flex flex-wrap items-center gap-2" data-capacity-seen={wantId}>
      {state.status === 'ok' ? <RefreshOnOk /> : null}
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="wantId" value={wantId} />
      {said ? (
        <span role="alert" className="text-caption text-muted-foreground">
          {said}
        </span>
      ) : null}
      <GotItSubmit label={labels.label} pending={labels.pending} />
    </form>
  )
}

/** Re-render the page once "Got it" says ok (the row and the bell's count go with it). */
function RefreshOnOk() {
  const router = useRouter()
  useEffect(() => {
    router.refresh()
  }, [router])
  return null
}

function GotItSubmit({ label, pending: pendingLabel }: { label: string; pending: string }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" size="sm" variant="ghost" disabled={pending} aria-busy={pending || undefined}>
      {pending ? pendingLabel : label}
    </Button>
  )
}
