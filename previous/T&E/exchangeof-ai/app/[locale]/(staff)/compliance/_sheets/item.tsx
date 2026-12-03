/* The item sheet's frame and its record anatomy (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md §3.3,
   §5.5; DESIGN-DIRECTION T3; BUILD-SPEC-W3-7 V10).

     Low-price hold · Seller 4 Holdings                 Previous  Next   ×     title, stepper
     0.55 ×                                                               24/32 the one number
     OpenAI capacity · US-East                                            13 muted
     Read the seller's statement, then release or reject.                  the next step
     ┌ the evidence the decision rests on (a statement, a Was / Now) ┐
     [Reject…]  █ Release █                                                the action — one
                                                                           filled, or a sentence
     ─────────────────────────────────────────────────────────────────     why not
     ▸ Price check · ▸ Seller's record · ▸ History                         closed folds

   · The frame is the house <RouteSheet> (672px, URL-owned), with Previous / Next in its title row
     over a host that steps (<SheetStepper>, J / K).
   · `data-template="record"` on the root, `data-sheet-next` on the sentence that names who acts,
     `data-sheet-nothing` on the sentence that says why there is nothing to press (the W7 markers).
   · After a decision the sheet says so and offers the next row (<Decided>); it never moves on.
   · A seat that may not read this kind (an officer, who reads counts) gets the house REF — one
     sentence, the rule in Details — and ONE audit row, written before anything renders.

   Composed, not installed: 21st.dev searched 26 Sep 2026 ("compliance review queue item detail
   panel decision approve reject evidence sections") — AI-agent approval cards (#12387, #23595,
   #23792), a bulk approve dropdown (#24840, the never list) and disclosure groups (#25011, #14029)
   the house <Fold> already is. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { RouteSheet } from '@/components/app/route-sheet'
import { Decided } from '@/components/staff/decided'
import { SheetStepper } from '@/components/staff/sheet-stepper'
import { clock } from '@/lib/clock'
import { stamp } from '@/lib/fmt/fmt-v0'
import { writeAuditOnce } from '@/lib/queries/auth/audit'
import { DONE_FOUR_EYES, DONE_NOTICE } from './done'
import type { ComplianceSheetProps } from './types'

/** The sheet around a record: title row, stepper, close. */
export async function SheetFrame({
  p,
  title,
  status,
  children,
  footerSlot = false,
}: {
  p: ComplianceSheetProps
  /** The record's name alone; its chip is `status` (Round 4 · polish §1.9). */
  title: ReactNode
  /** The line under the title: the record's one chip, muted. */
  status?: ReactNode
  children: ReactNode
  footerSlot?: boolean
}) {
  const [t, c] = await Promise.all([getTranslations('compliance'), getTranslations('common')])
  const stepper =
    p.stepper && (p.stepper.prev || p.stepper.next) ? (
      <SheetStepper
        prevHref={p.stepper.prev}
        nextHref={p.stepper.next}
        labels={{ group: c('staff.stepper.label'), previous: c('staff.stepper.previous'), next: c('staff.stepper.next') }}
      />
    ) : undefined
  return (
    <RouteSheet
      kind={p.kind}
      id={p.id}
      closeHref={p.closeHref}
      title={title}
      status={status}
      description={t('todo.sheet.description')}
      descriptionHidden
      closeLabel={c('sheet.close')}
      stepper={stepper}
      footerSlot={footerSlot}
    >
      {children}
    </RouteSheet>
  )
}

/** A record's title: its name. The chip that used to ride beside it is the sheet's `status` line
 *  now (Round 4 · polish §1.9) — pass it to <SheetFrame status=…>. */
export function SheetTitle({ name }: { name: string }) {
  return <span>{name}</span>
}

export type SheetFold = { name: string; summary: string; hint?: string; content: ReactNode }

/** T3: the one number, the next step, the evidence, the action, then the closed folds. */
export function ItemRecord({
  kind,
  subject,
  number,
  sub,
  'data-sheet-next': next,
  evidence,
  action,
  'data-sheet-nothing': nothing,
  folds = [],
}: {
  /** The W7 marker of the root: a record sheet (T3). Spelled at every call site, so each sheet
   *  file carries its own marker (tests/perimeter/w-markers.test.ts reads the files). */
  'data-template': 'record'
  kind: string
  /** Who or what the record is about, as unboxed facts, before everything else (ui-rules §11 "the
   *  subject comes first"; S27d: the waitlist applicant). */
  subject?: ReactNode
  /** The one number the decision turns on, quiet (`<Rate>` / `<Figure>`). */
  number?: ReactNode
  /** A muted line under the number. */
  sub?: ReactNode
  /** One sentence naming who acts next — drawn with `data-sheet-next`. */
  'data-sheet-next': ReactNode | null
  /** What the decision rests on, read before the action (a signed statement, a Was / Now). */
  evidence?: ReactNode
  /** The forms: one filled button at most. */
  action?: ReactNode
  /** Why there is nothing to press, when there is no action — drawn with `data-sheet-nothing`. */
  'data-sheet-nothing'?: ReactNode
  folds?: SheetFold[]
}) {
  return (
    <div className="flex flex-col gap-5" data-template="record" data-compliance-sheet={kind}>
      {subject ? <div data-sheet-subject="">{subject}</div> : null}
      {number || sub ? (
        <div data-sheet-number="">
          {number ? <div className="text-display font-semibold">{number}</div> : null}
          {sub ? <p className="m-0 mt-0.5 text-footnote text-muted-foreground">{sub}</p> : null}
        </div>
      ) : null}
      {next ? (
        <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
          {next}
        </p>
      ) : null}
      {evidence ?? null}
      <div className="flex flex-col gap-3" data-sheet-actions="">
        {action ??
          (nothing ? (
            <p className="m-0 max-w-[60ch] text-footnote text-muted-foreground" data-sheet-nothing="">
              {nothing}
            </p>
          ) : null)}
      </div>
      {folds.length > 0 ? (
        <div className="flex flex-col gap-3 border-t border-border pt-4" data-sheet-folds="">
          {folds.map((f) => (
            <Fold key={f.name} name={f.name} summary={f.summary} hint={f.hint}>
              {f.content}
            </Fold>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** The kind's word, as a sheet title when the record itself is not drawn. */
async function kindWord(kind: string): Promise<string> {
  const t = await getTranslations('compliance')
  const key = `todo.kind.${kind === 'halt-new' ? 'halt' : kind}`
  return t.has(key as never) ? t(key as never) : t('todo.title')
}

/** After a decision: one status line, and the next row (or "That was the last one."). */
export async function DoneSheet({ p, outcome }: { p: ComplianceSheetProps; outcome: string }) {
  const [rt, c] = await Promise.all([getTranslations(), getTranslations('common')])
  const four = DONE_FOUR_EYES[outcome]
  const status = four
    ? c('staff.decided', { outcome: rt(four as never), time: stamp(clock().iso()) })
    : rt((DONE_NOTICE[outcome] ?? 'compliance.shared.refused.fallback') as never)
  return (
    <SheetFrame p={{ ...p, stepper: null }} title={await kindWord(p.kind)}>
      <div className="flex flex-col gap-5" data-template="record" data-compliance-sheet={p.kind} data-sheet-done={outcome}>
        <Decided status={status} next={p.after} last={c('staff.stepper.last')} />
      </div>
    </SheetFrame>
  )
}

/** The record is not there (decided meanwhile, withdrawn, a pasted id): one sentence. */
export async function MissingSheet({ p }: { p: ComplianceSheetProps }) {
  const t = await getTranslations('compliance')
  return (
    <SheetFrame p={p} title={await kindWord(p.kind)}>
      <div data-template="record" data-compliance-sheet={p.kind} data-sheet-missing="">
        <EmptyState sentence={t('shared.refused.not_found')} />
      </div>
    </SheetFrame>
  )
}

/** The rule a refused sheet cites (A5 §6.1; the rule shape every refusal map uses). */
export const SHEET_RULE = 'ADR-0012; w5-staff-lists.md §6.1 — the officers read compliance counts, never a case: an item sheet opens for a seat that reads cases'

/** A seat that opens To do but may not read this kind of case: the REF and its one audit row. */
export async function RefusedSheet({ p }: { p: ComplianceSheetProps }) {
  const s = p.session
  const resource = p.selfHref
  const auditId = await writeAuditOnce(`${s.sessionId}|compliance.access_denied|${resource}`, {
    tenantId: s.organizationId,
    actorUserId: s.userId,
    actorRole: s.role,
    action: 'compliance.access_denied',
    resource,
    ip: s.ip,
    meta: { sheet: p.kind, role: s.role ?? 'none', org_type: s.orgType ?? 'none', page_rule: 'compliance.case.read' },
  })
  const [t, c] = await Promise.all([getTranslations('compliance'), getTranslations('common')])
  return (
    <SheetFrame p={{ ...p, stepper: null }} title={await kindWord(p.kind)}>
      <div data-template="record" data-compliance-sheet={p.kind} data-sheet-refused="">
        <Refusal
          code="permission_denied"
          rule={SHEET_RULE}
          message={t('guard.permissionDenied')}
          auditId={auditId ?? undefined}
          labels={{ label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }}
        />
      </div>
    </SheetFrame>
  )
}
