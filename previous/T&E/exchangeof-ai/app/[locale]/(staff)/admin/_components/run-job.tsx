'use client'
/* <RunJob> — "Run a job ⌄" in the Health header (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md
   §4.6: "an outline DropdownMenu of job words → inline confirm 'Run {job} now?' →
   runJobNowAction, unchanged").

     [Run a job ⌄]   → a menu of the jobs by their names ("Audit chain check", "Price expiry" …)
                     → the house confirm in place: "Run Audit chain check now?", "It runs once,
                       now, as it would on schedule.", [Run now] [Cancel]

   The operator picks a job, is asked once, and the job runs through the admin area's own
   `runJobNowAction` (lib/actions/admin/jobs.ts) with the admin forms' idempotency key and
   banner (components/admin/admin-form.tsx `Banner`: done, refused with its remedy, failed with
   its reference). A run changes what Health reads, so the route refreshes when it settles.
   Nothing runs from the menu itself: choosing only opens the question.

   Built from the stock `components/ui/dropdown-menu.tsx` and `button.tsx` (the pattern of
   components/app/more-menu.tsx) and the house <ConfirmSubmit> in controlled mode. 21st.dev,
   searched 26 Sep 2026 ("dropdown menu button run action confirm before running"): #1575 and
   #11876 are the stock shadcn dropdown already installed; #3918 Split Button pairs a primary
   action with the menu, and there is no primary job; #7913 Confirmation Button swaps its label
   for ✅ / ❌ glyphs (banned beside words); #24884 is a drag-to-confirm gesture (banned). */
import { ChevronDown } from 'lucide-react'
import { useActionState, useEffect, useRef, useState } from 'react'

import { IDLE, type AdminActionState } from '@/components/admin/action-state'
import { Banner, type AdminFormLabels } from '@/components/admin/admin-form'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { SubmitButton } from '@/components/app/submit-button'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useRouter } from '@/i18n/navigation'
import { runJobNowAction } from '@/lib/actions/admin/jobs'

export type RunJobChoice = {
  /** The job kind — the code the action takes and `data-job-kind` carries. */
  kind: string
  /** Its name in the reader's language. */
  word: string
  /** "Run {job} now?", filled on the server. */
  title: string
}

export type RunJobLabels = {
  /** "Run a job". */
  trigger: string
  /** "It runs once, now, as it would on schedule." */
  consequence: string
  /** The confirming submit — "Run now". */
  submit: string
  submitting: string
  cancel: string
  form: AdminFormLabels
}

export function RunJob({ jobs, labels }: { jobs: readonly RunJobChoice[]; labels: RunJobLabels }) {
  const [chosen, setChosen] = useState<RunJobChoice | null>(null)
  const [state, formAction] = useActionState(runJobNowAction, IDLE)
  const [key, setKey] = useState(() => crypto.randomUUID())
  const router = useRouter()
  const handled = useRef<AdminActionState | null>(null)

  useEffect(() => {
    if (state.status === 'idle' || handled.current === state) return
    handled.current = state
    setKey(crypto.randomUUID())
    setChosen(null)
    router.refresh()
  }, [state, router])

  if (jobs.length === 0) return null

  return (
    <div className="flex flex-col items-end gap-2" data-run-job="">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" data-run-job-trigger="">
            {labels.trigger}
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-80 min-w-56 overflow-y-auto">
          {jobs.map((j) => (
            <DropdownMenuItem key={j.kind} data-job-kind={j.kind} title={j.kind} onSelect={() => setChosen(j)}>
              {j.word}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <form action={formAction} noValidate className="m-0 flex max-w-[28rem] flex-col items-end gap-2">
        <input type="hidden" name="idempotencyKey" value={key} />
        <input type="hidden" name="kind" value={chosen?.kind ?? ''} />
        <Banner state={state} labels={labels.form} />
        <ConfirmSubmit
          labels={{ title: chosen?.title ?? '', consequence: labels.consequence, trigger: labels.trigger, cancel: labels.cancel }}
          tone="default"
          open={chosen !== null}
          onCancel={() => setChosen(null)}
        >
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
        </ConfirmSubmit>
      </form>
    </div>
  )
}
