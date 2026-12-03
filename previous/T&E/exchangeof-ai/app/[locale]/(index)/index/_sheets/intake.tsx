/* <IntakeSheet> — one transfer's proof pack, opened over Index › Inputs › Transfers in
   (`/index/inputs?sheet=intake&id=<slice>`) (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.16,
   BUILD-SPEC-W3-7 §7.2 "intake"; DESIGN-DIRECTION T3). NO DECISION FROM A LIST (S3): the Inputs table
   only opens this sheet; Accept and Reject… are here.

   THE RECORD, TOP TO BOTTOM (T3), the proof-pack sheet's shape (./pack.tsx) over the Inputs list:
     · the title names the transfer — "{instrument} · {region}" — with its one chip, Waiting,
       Accepted or Rejected; Previous / Next step through the Inputs list in its order (V10);
     · ONE number: the settled price per unit, quiet;
     · one sentence naming what happens next, and directly under it the action: "Reject…" (outline,
       the reason inside its confirm) and the one filled "Accept" — the index area's own
       `rejectIntakeAction` and `acceptIntakeAction`, unchanged. An incomplete pack cannot be printed
       (ADR-03): the sentence says so and only Reject… stays. A seat without `index.intake.accept`
       is told who decides, and nothing is drawn to press;
     · closed folds: What is on file (the ten items), Details (the transfer's id and the pack's
       fingerprint — copy-verbatim, `translate="no"`), History (when the pack was returned before).

   Once decided the pack says so and offers the next waiting one as a link — it never moves on by
   itself (A5 §3.3). Every read is the index role's through the page's gated context; the reason a
   pack is rejected stays in `index.*` and the desk never reads it (rule 13). */
import { getTranslations } from 'next-intl/server'
import { cache, Suspense } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { Figure } from '@/components/figure/figure'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { IndexActionForm } from '@/components/index/action-form'
import { Checklist } from '@/components/index/checklist'
import type { IndexContext } from '@/components/index/index-frame'
import { intakeState, INTAKE_STATE } from '@/components/index/inputs'
import { Decided } from '@/components/staff/decided'
import { SheetStepper } from '@/components/staff/sheet-stepper'
import type { Locale } from '@/i18n/routing'
import { acceptIntakeAction } from '@/lib/actions/index/intake'
import type { AppSession } from '@/lib/auth/session'
import { stamp } from '@/lib/fmt/fmt-v0'
import { referenceObservation } from '@/lib/index/observations'
import { dbNow, intakeRow, type IntakeRow } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { packItems } from '@/lib/queries/staff/index-today'
import { routes } from '@/lib/routes'
import { instrumentLabel, regionLabel } from '@/lib/ui/labels'
import { PackReturn } from '../_components/pack-return'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type IntakeSheetProps = {
  /** `?id=` — any string the URL carried; a malformed or foreign one reads its one sentence. */
  id: string
  locale: Locale
  ctx: IndexContext
  /** The Inputs list's slice ids, in its order (waiting first): Previous / Next step through it. */
  order: readonly string[]
  /** The waiting ones among them, for "Next: …" once this pack is decided. */
  waiting: readonly string[]
  closeHref: string
}

/** One read per pack: the title and the body share it. A malformed id reads nothing. */
const readIntake = cache(async (session: AppSession, id: string): Promise<{ now: string; row: IntakeRow | null } | null> =>
  UUID.test(id) ? asReader(session, async (tx) => ({ now: (await dbNow(tx)).now, row: await intakeRow(tx, id) })) : null,
)

export async function IntakeSheet(p: IntakeSheetProps) {
  const [t, c, root] = await Promise.all([getTranslations('index'), getTranslations('common'), getTranslations()])
  const at = p.order.indexOf(p.id)
  const prev = at > 0 ? routes.index.sheet.intake(p.order[at - 1]!) : null
  const next = at >= 0 && at < p.order.length - 1 ? routes.index.sheet.intake(p.order[at + 1]!) : null
  return (
    <RouteSheet
      kind="intake"
      id={p.id}
      closeHref={p.closeHref}
      title={<IntakeTitle id={p.id} session={p.ctx.session} />}
      description={t('pack.description')}
      descriptionHidden
      closeLabel={c('sheet.close')}
      stepper={
        <SheetStepper
          prevHref={prev}
          nextHref={next}
          labels={{ group: root('common.staff.stepper.label'), previous: root('common.staff.stepper.previous'), next: root('common.staff.stepper.next') }}
        />
      }
    >
      <Suspense key={`intake:${p.id}`} fallback={<GhostRecord rows={6} cols={1} />}>
        <IntakeBody {...p} />
      </Suspense>
    </RouteSheet>
  )
}

/** "{instrument} · {region}": the transfer as the Inputs list names it. */
function transferName(root: unknown, r: Pick<IntakeRow, 'instrument' | 'region'>): string {
  return `${instrumentLabel(root, r.instrument)} · ${regionLabel(root, r.region)}`
}

async function IntakeTitle({ id, session }: { id: string; session: AppSession | null }) {
  const [t, root] = await Promise.all([getTranslations('index'), getTranslations()])
  const data = session ? await readIntake(session, id) : null
  const r = data?.row
  if (!r) return <>{t('pack.onFile')}</>
  const state = intakeState(r)
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span data-instrument={r.instrument}>{transferName(root, r)}</span>
      <StateChip code={state} gloss={t(INTAKE_STATE[state].gloss as never)} tone={INTAKE_STATE[state].tone} />
    </span>
  )
}

async function IntakeBody({ id, locale, ctx, waiting }: IntakeSheetProps) {
  const [t, c, x, root] = await Promise.all([getTranslations('index'), getTranslations('common'), getTranslations('transfers'), getTranslations()])
  const methodHref = `/${locale}${routes.method}`
  const data = ctx.session ? await readIntake(ctx.session, id) : null
  const r = data?.row ?? null
  if (!data || !r) return <EmptyState sentence={t('intake.empty')} />

  const state = intakeState(r)
  /* DECIDED: say so, and offer the next waiting pack as a link. */
  if (state !== 'waiting') {
    const nextId = waiting.find((w) => w !== r.sliceId) ?? null
    const said = state === 'accepted' ? t('pack.accepted') : root('common.staff.fourEyes.returned')
    return (
      <div className="flex flex-col gap-5" data-template="record" data-intake-sheet={r.sliceId} data-decided-intake={state}>
        <div data-sheet-nothing="">
          <Decided
            status={r.decidedAt ? root('common.staff.decided', { outcome: said, time: stamp(r.decidedAt) }) : t('shared.done')}
            next={nextId ? { href: routes.index.sheet.intake(nextId), label: root('common.staff.stepper.next') } : null}
            last={root('common.staff.stepper.last')}
          />
        </div>
        {state === 'rejected' && r.decisionReason ? (
          <KeyValueList bordered={false} items={[{ label: t('intake.rejectReason'), value: r.decisionReason }]} />
        ) : null}
      </div>
    )
  }

  const price = r.effectiveAllInPerUnit ?? r.pricePerUnit
  const mayDecide = ctx.can('index.intake.accept')
  const passFail = { pass: t('shared.present'), fail: t('shared.missing') }
  const next = !mayDecide ? t('intake.decideOwner') : r.complete ? t('pack.next') : t('refusal.evidence_pack_incomplete')
  const history: KeyValueItem[] =
    r.decision === 'rejected'
      ? [
          { label: t('intake.previouslyRejected'), value: r.decisionReason ?? '—' },
          ...(r.decidedAt ? [{ label: t('intake.col.decidedAt'), value: <Stamp iso={r.decidedAt} /> }] : []),
        ]
      : []

  return (
    <div className="flex flex-col gap-5" data-template="record" data-intake-sheet={r.sliceId} data-complete={r.complete ? 'true' : 'false'}>
      {price ? (
        <div data-sheet-number="">
          <div className="text-display font-semibold">
            <Figure
              o={referenceObservation({ rate: price, unit: r.unit ?? '', currency: r.priceCurrency ?? 'USD', basis: 'desk_brokered', nInputs: 1, observedAt: r.settledAt ?? data.now })}
              where="index:sheet:intake:price"
              labels={ctx.figureLabels}
              methodHref={methodHref}
            />
          </div>
          <p className="m-0 mt-0.5 text-footnote text-muted-foreground">
            {t('intake.price')}
            {r.settledAt ? (
              <>
                {' · '}
                <Stamp iso={r.settledAt} mode="date" />
              </>
            ) : null}
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-3" data-sheet-actions="">
        {mayDecide ? (
          <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
            {next}
          </p>
        ) : (
          <p className="m-0 max-w-[60ch] text-body" data-sheet-nothing="">
            {next}
          </p>
        )}
        {mayDecide ? (
          <div className="flex flex-wrap items-start justify-end gap-2">
            <PackReturn
              sliceId={r.sliceId}
              labels={{
                trigger: t('inputs.reject'),
                title: t('intake.rejectConfirmTitle'),
                consequence: t('pack.returnConsequence'),
                reason: t('pack.reason'),
                submit: t('intake.reject'),
                cancel: t('shared.cancel'),
                form: ctx.form(t('intake.reject')),
              }}
            />
            {r.complete ? <IndexActionForm id={`accept-${r.sliceId}`} action={acceptIntakeAction} hidden={{ sliceId: r.sliceId }} labels={ctx.form(t('inputs.accept'))} /> : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        <Fold name="on-file" summary={t('pack.onFile')}>
          <Checklist
            labels={passFail}
            items={packItems(r).map((i) => ({ key: i.key, label: t(`intake.item.${i.label}` as never), pass: i.pass, detail: i.ubo === null ? undefined : i.ubo === 'found' ? t('intake.uboFound') : t('intake.uboNone') }))}
          />
        </Fold>
        <Fold name="details" summary={x('sheet.fold.details')}>
          <KeyValueList
            bordered={false}
            className="-mx-3.5"
            items={[
              { label: t('intake.slice'), value: <code translate="no" className="break-all">{r.sliceId}</code> },
              { label: c('fingerprint'), value: <code translate="no" className="break-all text-caption">{r.packSha256 ?? '—'}</code> },
            ]}
          />
        </Fold>
        {history.length > 0 ? (
          <Fold name="history" summary={x('sheet.fold.history')}>
            <KeyValueList bordered={false} className="-mx-3.5" items={history} />
          </Fold>
        ) : null}
      </div>
    </div>
  )
}
