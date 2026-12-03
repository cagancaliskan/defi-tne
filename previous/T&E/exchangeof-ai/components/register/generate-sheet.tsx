/* <GenerateSheet> — make one report, opened over Reports from the Generate menu:
   `/register/reports?sheet=generate&kind=monthly` (W3-L5, 26 Sep 2026; w3-register.md §4.7
   "Generate sheet"; DESIGN-DIRECTION T3; BUILD-SPEC-W3-7 §7.2 S12).

     Monthly report                                        ×
     Reports cover the last closed month, Aug 2026.        ← data-sheet-next
     [██ Generate report ██]

   and once it is made, in place of the button:

     Made. This link opens the report for fourteen days.
     ┌ https://…/r/<id>?t=…                    Copy link ┐   shown once — copy it now
     [██ Open the report ██]

   THE LINK IS SHOWN ONCE. `generateReportAction` returns the signed link to the person who made
   it and stores only its peppered hash (16 §10.8), so this is the one moment it can be copied or
   opened; the report sheet says what the link does afterwards and never offers to open it. The
   field is read-only and holds the whole address (the page's own origin in front of the path the
   action returns), so what is copied works from anywhere. After the answer the page behind is
   read again (`router.refresh()`), so the new row is in the table when the sheet closes.

   FOR (Round 4 · Part 2, debt #84). In the Departments experience the sheet asks who the report
   is for, above the button: the whole company (the first choice, and the default) or one of the
   company's live departments, by its own name. The choice posts as `departmentId` (empty = the
   whole company); the page preselects the department its chip row is filtered to. A company
   without departments, a team or a person, is never asked.

   BLOCKED. While the last closed month is over the 2% reconciliation band (16 §5.3 check 10) no
   report can be made: the sheet says so in the page's own rule sentence and shows the refusal —
   the worst gap, "Open the sources", the code in the Details fold — and no button. The menu does
   not offer this sheet while the gate blocks; this is for a bookmarked or typed URL.

   21st.dev (searched 26 Sep 2026, "generate report then copy share link shown once"): #29814
   Share Link Input Group (pulled and read), #23636, #26993, #10388, #27943, #336, #404. #29814 is
   the PATTERN — the link in a read-only field with its copy control inside it — but its payload
   ships a second button and dropdown-menu that would overwrite components/ui/** (rule 16), and a
   visibility picker this link does not have. Composed from the STOCK `input-group` and `button`,
   unmodified; the copy control is words, never an icon alone (DESIGN-DIRECTION §2.8). */
'use client'

import { useEffect, useState } from 'react'

import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { RouteSheet } from '@/components/app/route-sheet'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { useRouter } from '@/i18n/navigation'
import { generateReportAction } from '@/lib/actions/register/reports'
import type { RegisterState } from './action-state'
import { Banner, Labelled, RegisterForm, Submit, inputClass, type BannerLabels } from './form'
import { registerRefusalRule } from './refusals'

export type GenerateSheetLabels = {
  /** The kind's words: "Monthly report". */
  title: string
  /** "Reports cover the last closed month, Aug 2026." — or the no-reconciliation sentence. */
  period: string
  close: string
  submit: string
  pending: string
  /** "Made. This link opens the report for fourteen days." */
  made: string
  /** "shown once — copy it now" */
  once: string
  /** The read-only field's name: "Signed link". */
  link: string
  copy: string
  copied: string
  /** "Open the report" */
  open: string
  banner: BannerLabels
}

/** "For": the whole company or one department (debt #84). Drawn only in the Departments experience. */
export type GenerateFor = {
  /** The control's label. */
  label: string
  /** The first option's words: the whole company. */
  whole: string
  /** The company's live departments, by name, as the chips list them. */
  options: readonly { id: string; name: string }[]
  /** The department preselected (the chip the list is filtered to), or null for the whole company. */
  selected: string | null
}

export type GenerateBlocked = {
  /** "No report can be made until the last closed month reconciles." */
  note: string
  /** "Blocked: the worst gap in Aug 2026 is 2.40%." */
  message: string
  action: { label: string; href: string }
}

export function GenerateSheet({
  kind,
  locale,
  closeHref,
  labels,
  blocked,
  forWhom = null,
}: {
  kind: string
  locale: 'en' | 'tr'
  closeHref: string
  labels: GenerateSheetLabels
  blocked: GenerateBlocked | null
  /** Who the report is for — only in the Departments experience; null draws no choice. */
  forWhom?: GenerateFor | null
}) {
  return (
    <RouteSheet kind="generate" id="" closeHref={closeHref} title={<span data-sheet-title="">{labels.title}</span>} description={labels.period} descriptionHidden closeLabel={labels.close}>
      <div data-template="record" data-generate-sheet={kind} className="flex flex-col gap-5">
        {blocked ? (
          <div className="flex flex-col gap-3" data-generation-blocked="">
            <p className="m-0 text-body" data-sheet-nothing="">
              {blocked.note}
            </p>
            <Refusal code="recon_delta_blocked" rule={registerRefusalRule('recon_delta_blocked')} message={blocked.message} action={blocked.action} labels={labels.banner.refusal} />
          </div>
        ) : (
          <RegisterForm action={generateReportAction} locale={locale} hidden={{ kind }} className="flex flex-col gap-4">
            {(state) => <GenerateBody state={state} labels={labels} forWhom={forWhom} />}
          </RegisterForm>
        )}
      </div>
    </RouteSheet>
  )
}

function GenerateBody({ state, labels, forWhom }: { state: RegisterState; labels: GenerateSheetLabels; forWhom: GenerateFor | null }) {
  const router = useRouter()
  /* The new run belongs in the table behind the sheet: read the page again once it exists. */
  useEffect(() => {
    if (state.status === 'ok') router.refresh()
  }, [state, router])

  if (state.status === 'ok' && state.detail) return <Made path={state.detail} labels={labels} />

  return (
    <>
      <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
        {labels.period}
      </p>
      <Banner state={state} labels={labels.banner} />
      {/* The refusal's sentence is the banner above; the loader's reason code is one step
          away (Wave 1: a code on screen lives in a fold). */}
      {state.status === 'refused' && state.detail ? (
        <Fold summary={labels.banner.refusal.label} className="-mt-2 text-caption">
          <p className="m-0" data-recon-blocked="">
            <code>{state.detail}</code>
          </p>
        </Fold>
      ) : null}
      {forWhom && forWhom.options.length > 0 ? (
        <div className="max-w-sm" data-generate-for="">
          <Labelled id="generate-for" label={forWhom.label}>
            <select id="generate-for" name="departmentId" className={inputClass} defaultValue={forWhom.selected ?? ''}>
              <option value="">{forWhom.whole}</option>
              {forWhom.options.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Labelled>
        </div>
      ) : null}
      <div>
        <Submit label={labels.submit} pendingLabel={labels.pending} />
      </div>
    </>
  )
}

/** The link, shown once. `path` is the action's `/r/<id>?t=<token>`; the field holds the whole
 *  address. Only ever rendered after a post, so the page's own origin is known here. */
function Made({ path, labels }: { path: string; labels: GenerateSheetLabels }) {
  const href = typeof window === 'undefined' ? path : new URL(path, window.location.origin).href
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex flex-col gap-3" data-signed-link="">
      <p role="status" className="m-0 text-body">
        {labels.made}
      </p>
      <div className="flex flex-col gap-1">
        <InputGroup>
          <InputGroupInput readOnly value={href} aria-label={labels.link} data-report-url={path} onFocus={(e) => e.currentTarget.select()} />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              onClick={() => {
                void navigator.clipboard?.writeText(href).then(() => setCopied(true))
              }}
              data-copy-link=""
            >
              {copied ? labels.copied : labels.copy}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <p className="m-0 text-caption text-muted-foreground first-letter:uppercase">{labels.once}</p>
      </div>
      <div>
        <Button asChild>
          <a href={path} target="_blank" rel="noopener noreferrer" data-open-report="">
            {labels.open}
          </a>
        </Button>
      </div>
    </div>
  )
}
