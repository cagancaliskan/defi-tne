/* <PackSheet> — one proof pack, opened over Index › Today (`/index?sheet=pack&id=<slice>`) before
   it is printed (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md §5.7, DESIGN-DIRECTION T3).

   THE RECORD, TOP TO BOTTOM (T3):
     · the title names it — "Proof pack · {instrument} · {region}" — and the status line under it
       carries its one chip, complete or incomplete (Round 4 §1.9: a name-only title);
       Previous / Next step through the list it was opened from (V10);
     · ONE number: the settled price per unit, quiet (its provenance in its popover);
     · one sentence naming what happens next; the action is the sheet's FOOTER (Round 4 §1.9,
       S30: docked, so it is on the first screen whatever the body holds): "Return…" and the one
       filled "Accept and print" — both the index area's own actions, unchanged
       (`rejectIntakeAction`, `acceptIntakeAction`). An incomplete pack cannot be printed
       (market.print refuses it, ADR-03): the sentence says so and only Return stays. A seat that
       holds no `index.intake.accept` is told who decides, and nothing is drawn to press (the
       footer strip is not drawn when it is empty);
     · closed folds: What is on file (the ten items, present or missing), Details (the pack's
       fingerprint and the transfer's id — copy-verbatim, monospace, `translate="no"`), History
       (only when the pack was returned before).

   Once decided the pack leaves the list: the sheet says it is recorded and offers the next pack
   as a link — it never moves on by itself (A5 §3.3).

   THE BARRIER. Everything here is read under `asReader` (the index role) through the page's
   gated context; the reason a pack is returned for stays in `index.*` and is never shown to the
   desk (rule 13). */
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
import { Decided } from '@/components/staff/decided'
import { SheetStepper } from '@/components/staff/sheet-stepper'
import { acceptIntakeAction } from '@/lib/actions/index/intake'
import type { AppSession } from '@/lib/auth/session'
import { stamp } from '@/lib/fmt/fmt-v0'
import { referenceObservation } from '@/lib/index/observations'
import { dbNow, intakeRow, type IntakeRow } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { packItems, packPending } from '@/lib/queries/staff/index-today'
import { stepOf, type StaffRow } from '@/lib/queries/staff/work-queue'
import { routes } from '@/lib/routes'
import { instrumentLabel, regionLabel } from '@/lib/ui/labels'
import type { IndexSheetProps } from '.'
import { PackReturn } from '../_components/pack-return'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** One read per pack: the title and the body share it. A malformed id reads nothing. */
const readPack = cache(async (session: AppSession, id: string): Promise<{ now: string; row: IntakeRow | null } | null> =>
  UUID.test(id) ? asReader(session, async (tx) => ({ now: (await dbNow(tx)).now, row: await intakeRow(tx, id) })) : null,
)

type Tr = (key: string, vars?: Record<string, string>) => string

/** A row's title as the list words it (the stepper's "Next: …"). */
const titleOf = (t: Tr, r: StaffRow) => t(r.title.key, r.title.vars)

export async function PackSheet({ id, locale, ctx, rows, closeHref }: IndexSheetProps) {
  const [t, c, root] = await Promise.all([getTranslations('index'), getTranslations('common'), getTranslations()])
  const href = routes.index.sheet('pack', id)
  const self = rows.find((r) => r.href === href)
  const step = self ? stepOf(rows, self.key) : { prev: null, next: null }
  /* The status line and the footer are drawn only while the pack waits (the read is cached: the
     title and the body share it), so a decided pack has neither an empty line nor an empty strip. */
  const pack = ctx.session ? ((await readPack(ctx.session, id))?.row ?? null) : null
  const waiting = pack !== null && packPending(pack)
  const acts = waiting && ctx.can('index.intake.accept')
  return (
    <RouteSheet
      kind="pack"
      id={id}
      closeHref={closeHref}
      title={<PackTitle id={id} session={ctx.session} />}
      status={waiting ? <PackStatus row={pack} /> : undefined}
      footer={acts ? <PackActs row={pack} ctx={ctx} /> : undefined}
      description={t('pack.description')}
      descriptionHidden
      closeLabel={c('sheet.close')}
      stepper={
        <SheetStepper
          prevHref={step.prev?.href ?? null}
          nextHref={step.next?.href ?? null}
          labels={{ group: root('common.staff.stepper.label'), previous: root('common.staff.stepper.previous'), next: root('common.staff.stepper.next') }}
        />
      }
    >
      <Suspense key={`pack:${id}`} fallback={<GhostRecord rows={6} cols={1} />}>
        <PackBody id={id} locale={locale} ctx={ctx} rows={rows} closeHref={closeHref} kind="pack" />
      </Suspense>
    </RouteSheet>
  )
}

async function PackTitle({ id, session }: { id: string; session: AppSession | null }) {
  const [t, root] = await Promise.all([getTranslations('index'), getTranslations()])
  const data = session ? await readPack(session, id) : null
  const r = data?.row
  if (!r) return <>{t('pack.onFile')}</>
  const series = `${instrumentLabel(root, r.instrument)} · ${regionLabel(root, r.region)}`
  return <>{t('today.row.packTitle', { series })}</>
}

/** The status line under the name-only title: the pack's one chip, while it waits. */
async function PackStatus({ row: r }: { row: IntakeRow }) {
  const t = await getTranslations('index')
  return <StateChip code={r.complete ? 'complete' : 'incomplete'} gloss={t(`states.${r.complete ? 'complete' : 'incomplete'}`)} tone={r.complete ? 'done' : 'progress'} />
}

/** The footer strip: Return… and, for a complete pack, the one filled "Accept and print" — drawn
 *  only while the pack waits, and only for a seat that decides. */
async function PackActs({ row: r, ctx }: { row: IntakeRow; ctx: IndexSheetProps['ctx'] }) {
  const t = await getTranslations('index')
  return (
    <>
      <PackReturn
        sliceId={r.sliceId}
        size="default"
        labels={{
          trigger: t('pack.return'),
          title: t('pack.returnTitle'),
          consequence: t('pack.returnConsequence'),
          reason: t('pack.reason'),
          submit: t('pack.returnSubmit'),
          cancel: t('shared.cancel'),
          form: ctx.form(t('pack.returnSubmit')),
        }}
      />
      {r.complete ? <IndexActionForm id={`accept-${r.sliceId}`} action={acceptIntakeAction} hidden={{ sliceId: r.sliceId }} labels={ctx.form(t('today.action.acceptPrint'))} size="default" /> : null}
    </>
  )
}

async function PackBody({ id, locale, ctx, rows }: IndexSheetProps) {
  const [t, c, x, root] = await Promise.all([getTranslations('index'), getTranslations('common'), getTranslations('transfers'), getTranslations()])
  const tr = root as unknown as Tr
  const methodHref = `/${locale}${routes.method}`
  const data = ctx.session ? await readPack(ctx.session, id) : null
  const r = data?.row ?? null
  if (!data || !r) return <EmptyState sentence={t('intake.empty')} action={{ label: t('nav.inputs'), href: routes.index.inputs }} />

  /* DECIDED: the pack has left the list. Say so, and offer the next pack as a link. */
  if (!packPending(r)) {
    const next = rows.find((row) => row.href !== routes.index.sheet('pack', id) && row.href.startsWith(`${routes.index.root}?sheet=pack`)) ?? null
    /* "Accepted. Recorded at …" / "Returned. Recorded at …". The index catalogue has the state
       words in lower case only (`index.states.*`, chip glosses), and case is never folded in
       code (lint:fmt), so the outcome is its own sentence-initial word (`index.pack.accepted`,
       added at the W5 closing gate). */
    const said = r.referenceId ? t('pack.accepted') : root('common.staff.fourEyes.returned')
    return (
      <div className="flex flex-col gap-5" data-template="record" data-pack-sheet={r.sliceId} data-decided-pack={r.referenceId ? 'accepted' : 'rejected'}>
        <Decided
          status={r.decidedAt ? root('common.staff.decided', { outcome: said, time: stamp(r.decidedAt) }) : t('shared.done')}
          next={next ? { href: next.href, label: root('common.staff.stepper.nextItem', { item: titleOf(tr, next) }) } : null}
          last={root('common.staff.stepper.last')}
        />
      </div>
    )
  }

  const price = r.effectiveAllInPerUnit ?? r.pricePerUnit
  const mayDecide = ctx.can('index.intake.accept')
  const items = packItems(r)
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
    <div className="flex flex-col gap-5" data-template="record" data-pack-sheet={r.sliceId} data-complete={r.complete ? 'true' : 'false'}>
      {price ? (
        <div data-sheet-number="">
          <div className="text-display font-semibold">
            <Figure
              o={referenceObservation({ rate: price, unit: r.unit ?? '', currency: r.priceCurrency ?? 'USD', basis: 'desk_brokered', nInputs: 1, observedAt: r.settledAt ?? data.now })}
              where="index:sheet:pack:price"
              labels={ctx.figureLabels}
              methodHref={methodHref}
            />
          </div>
          <p className="m-0 mt-0.5 text-footnote text-muted-foreground">{t('intake.price')}</p>
        </div>
      ) : null}

      {/* What happens next; the act itself is the footer's (PackActs). */}
      {mayDecide ? (
        <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
          {next}
        </p>
      ) : (
        <p className="m-0 max-w-[60ch] text-body" data-sheet-nothing="">
          {next}
        </p>
      )}

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        <Fold name="on-file" summary={t('pack.onFile')}>
          <Checklist
            labels={passFail}
            items={items.map((i) => ({ key: i.key, label: t(`intake.item.${i.label}`), pass: i.pass, detail: i.ubo === null ? undefined : i.ubo === 'found' ? t('intake.uboFound') : t('intake.uboNone') }))}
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
