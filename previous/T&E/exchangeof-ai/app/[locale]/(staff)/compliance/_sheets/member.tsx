/* The member file — `/compliance/members?sheet=member&id=<tenant>&part=summary|checks|payouts|history`
   (Wave 6, W6-L2, 26 Sep 2026; w6-staff-merges.md §6.6; BUILD-SPEC-W3-7 V10, V11, §7.2 S39).

     Demir Yazılım                                   [In review]      Previous  Next   ×
     A business check waits for a decision.                            the next step
     [Decide it in To do →]                                            outline: To do decides
     [Summary]  Checks  Payouts  History                               parts, a solid fill
     Kind            Company
     Jurisdiction    TR
     Verified to     Buy
     Joined          12 Mar 2026
     People          1
     Buyer card cap  $2,400 of $25,000 this month

   What compliance knows about one member and whether it may trade — and nothing it does not need
   (founder, 25 Sep: "no unnecessary data should be shown"): no email, no address, no person's
   name but the deciders', a payout account by its holder, bank country and last four characters
   only (the whole reference is never selected — lib/queries/compliance/members.ts).

   THE FILE DECIDES NOTHING (A6 §6.6). What waits on compliance for this member is one sentence and
   one outline link, "Decide it in To do →", to the item's own To do sheet (`routes.compliance.
   sheet(kind, id)`, V11) — one place to decide. With nothing waiting, the sentence says so and there
   is nothing to press (`data-sheet-nothing`).

   PARTS ARE LINKS (`part=`), the house `PageTabs` with its solid fill, never a line under a tab.
   Summary is the default and is written as no part. Previous and Next step through the page of the
   list the reader opened it from, in its order, on the same part (V10: words, never ‹ ›).

   The sheet reads through the session the page's gate admitted (`compliance.case.read`), never its
   own; an id that is not a customer organisation answers one sentence, never a throw.

   Composed, not installed: 21st.dev searched 26 Sep 2026 ("compliance member profile side panel
   with tabs summary checks payouts history") — #28358 (a tabbed settings card with its own
   primitives), #26142 (an edit-profile form sheet), #2708 and #25160 (avatars and coloured status
   badges beside names, banned); A6 §11 already chose `RouteSheet` + `PageTabs` with `part=`. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { PageTabs } from '@/components/app/page-header'
import { RouteSheet } from '@/components/app/route-sheet'
import { MEMBER_PARTS, memberHref, outcomeWord, tierWordKey, type MemberPart } from '@/components/compliance/records-model'
import { ComplianceTable, type ComplianceColumn, type ComplianceRow } from '@/components/compliance/table'
import { complianceTableLabels } from '@/components/compliance/table-labels'
import { Money, Rate, screenTone, Stamp, StateChip } from '@/components/figure'
import type { ChipTone } from '@/components/figure/state-chip'
import { SheetStepper } from '@/components/staff/sheet-stepper'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { AppSession } from '@/lib/auth/session'
import { memberFile, type MemberFile, type MemberStanding } from '@/lib/queries/compliance/members'
import { routes } from '@/lib/routes'
import { membersSearchHref } from '../_views/members-search'
import { decisionsTable } from '../_views/records'
import { SheetTitle } from './item'

/** A standing's chip group: trading as normal, a case open, a measure in force. */
export const STANDING_TONE: Readonly<Record<MemberStanding, ChipTone>> = {
  active: 'done',
  review: 'progress',
  penalty: 'refused',
  suspended: 'refused',
}

/** A message with `{name}` placeholders filled by rendered parts — the language decides where each
 *  figure sits (`t.raw`, so next-intl never formats a placeholder it has no value for). */
function slots(template: string, parts: Record<string, ReactNode>): ReactNode {
  return template.split(/\{(\w+)\}/).map((piece, i) => (i % 2 === 1 ? <span key={i}>{parts[piece] ?? null}</span> : piece))
}

export async function MemberSheet({
  session,
  id,
  part,
  page,
  closeHref,
  siblings,
  s = null,
}: {
  session: AppSession
  id: string
  part: MemberPart
  /** The list's page the sheet was opened from; its links keep it. */
  page: number
  /** The list on that page, without the sheet. */
  closeHref: string
  /** The ids of that page's rows, in the list's order — Previous and Next step through them. */
  siblings: readonly string[]
  /** The list's sealed search (`?s=`), when it was opened from one: the part tabs and Previous /
   *  Next keep it, so moving inside the sheet never drops the reader back on the unsearched list. */
  s?: string | null
}) {
  const [t, c, file] = await Promise.all([getTranslations('compliance'), getTranslations('common'), memberFile(session, id)])
  const hrefOf = (member: string, p: MemberPart) => (s ? membersSearchHref({ member, page, part: p, s }) : memberHref(member, page, p))
  const at = siblings.indexOf(id)
  const prev = at > 0 ? hrefOf(siblings[at - 1], part) : null
  const next = at !== -1 && at < siblings.length - 1 ? hrefOf(siblings[at + 1], part) : null
  const stepper =
    prev || next ? (
      <SheetStepper prevHref={prev} nextHref={next} labels={{ group: c('staff.stepper.label'), previous: c('staff.stepper.previous'), next: c('staff.stepper.next') }} />
    ) : undefined
  const frame = (title: ReactNode, body: ReactNode, status?: ReactNode) => (
    <RouteSheet kind="member" id={id} closeHref={closeHref} title={title} status={status} description={t('members.title')} descriptionHidden closeLabel={c('sheet.close')} stepper={stepper}>
      {body}
    </RouteSheet>
  )

  if (!file) {
    return frame(
      t('members.title'),
      <div data-template="record" data-compliance-sheet="member" data-sheet-missing="">
        <EmptyState sentence={t('shared.refused.not_found')} />
      </div>,
    )
  }

  const m = file.member
  const waiting = file.waiting[0] ?? null
  // One part at a time: only the part the URL names is drawn.
  const body =
    part === 'summary'
      ? await summaryPart(file)
      : part === 'checks'
        ? await checksPart(file)
        : part === 'payouts'
          ? await payoutsPart(file)
          : file.history.length === 0
            ? <EmptyState sentence={t('records.zero.decisions')} />
            : await decisionsTable({ rows: file.history, member: false, where: 'compliance/members:history' })
  const title = <SheetTitle name={m.name} />
  const status = <StateChip code={m.standing} gloss={t(`members.standing.${m.standing}`)} tone={STANDING_TONE[m.standing]} />
  const parts = (
    <PageTabs
      label={m.name}
      scroll={false}
      items={MEMBER_PARTS.map((p) => ({ label: t(`members.parts.${p}`), href: hrefOf(id, p), current: p === part }))}
    />
  )

  return frame(
    title,
    <div className="flex flex-col gap-5" data-template="record" data-compliance-sheet="member" data-part={part}>
      {waiting ? (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
            {t('members.sheet.waiting', { what: t(`todo.kind.${waiting.kind}`) })}
          </p>
          <Button asChild variant="outline">
            <Link href={routes.compliance.sheet(waiting.kind, waiting.id)} data-member-decide={waiting.kind}>
              {t('members.sheet.decide')}&nbsp;<span aria-hidden="true">→</span>
            </Link>
          </Button>
        </div>
      ) : (
        <p className="m-0 max-w-[60ch] text-body text-muted-foreground" data-sheet-nothing="">
          {t('members.sheet.nothing')}
        </p>
      )}
      {parts}
      {body}
    </div>,
    status,
  )
}

/** "Verified to": the tier's word, or its code where no word is written (T3). */
async function tierOf(tier: string): Promise<ReactNode> {
  const t = await getTranslations('compliance')
  const key = tierWordKey(tier)
  return key ? t(key) : <span translate="no">{tier}</span>
}

async function summaryPart(file: MemberFile) {
  const t = await getTranslations('compliance')
  const m = file.member
  const items: KeyValueItem[] = [
    { label: t('members.col.kind'), value: t(`members.kind.${m.kind}`) },
    { label: t('kyb.field.jurisdiction'), value: <span translate="no">{m.jurisdiction}</span> },
    { label: t('members.col.verified'), value: await tierOf(m.tier) },
    { label: t('members.summary.joined'), value: <Stamp iso={m.joinedAt} mode="date" /> },
    { label: t('members.summary.people'), value: <Rate v={String(m.people)} unit="count" decimals={0} /> },
    {
      label: t('concentration.cardCap'),
      value: slots(t.raw('members.cardUse') as string, {
        used: <Money v={file.cardUse.usedUsd} currency="USD" decimals={0} />,
        cap: <Money v={file.cardUse.capUsd} currency="USD" decimals={0} />,
      }),
    },
  ]
  return <KeyValueList items={items} />
}

async function checksPart(file: MemberFile) {
  const [t, c, labels] = await Promise.all([getTranslations('compliance'), getTranslations('common'), complianceTableLabels()])
  const { business, screening, identity } = file.checks
  if (business.length === 0 && screening.length === 0 && identity === null) return <EmptyState sentence={c('table.empty')} />

  const triggerWord = (trigger: string): string => (t.has(`reverification.trigger.${trigger}`) ? t(`reverification.trigger.${trigger}`) : t('reverification.trigger.unknown'))
  const businessColumns: ComplianceColumn[] = [
    { id: 'asked', header: t('kyb.field.tierRequested'), width: '12ch' },
    { id: 'granted', header: t('kyb.field.tierGranted'), width: '12ch' },
    { id: 'status', header: t('kyb.field.status'), width: '22ch' },
    { id: 'opened', header: t('kyb.field.createdAt'), width: '14ch' },
    { id: 'trigger', header: t('reverification.eventTrigger'), width: '24ch', clip: true },
  ]
  const businessRows: ComplianceRow[] = await Promise.all(
    business.map(async (b) => ({
      key: b.kybCheckId,
      cells: {
        asked: await tierOf(b.tierRequested),
        granted: b.tierGranted ? await tierOf(b.tierGranted) : '—',
        status: <StateChip code={b.status} gloss={t(`states.kybStatus.${b.status}`)} />,
        opened: <Stamp iso={b.createdAt} mode="date" />,
        trigger: b.eventTrigger ? triggerWord(b.eventTrigger) : '—',
      },
      mobile: {
        title: t(`states.kybStatus.${b.status}`),
        meta: <Stamp iso={b.createdAt} mode="date" />,
      },
    })),
  )

  const finding = (s: (typeof screening)[number]): string => {
    const word = s.outcome ? outcomeWord('sanctions', s.outcome) : null
    return word ? t(`records.outcome.${word}`) : (s.disposition ?? '—')
  }
  const screeningColumns: ComplianceColumn[] = [
    { id: 'when', header: t('records.col.when'), width: '14ch' },
    { id: 'result', header: t('kyb.field.sanctions'), width: '24ch' },
    { id: 'finding', header: t('sanctions.outcomeLabel'), width: '22ch', clip: true },
    { id: 'by', header: t('sanctions.disposedBy'), width: '18ch', clip: true },
  ]
  const screeningRows: ComplianceRow[] = screening.map((s) => ({
    key: s.screenId,
    cells: {
      when: <Stamp iso={s.screenedAt} mode="date" />,
      result: <StateChip code={s.result} gloss={t(`states.screenResult.${s.result}`)} tone={screenTone(s.result)} />,
      finding: finding(s),
      by: s.disposedByName ?? '—',
    },
    mobile: { title: finding(s), meta: <Stamp iso={s.screenedAt} mode="date" /> },
  }))

  return (
    <div className="flex flex-col gap-6">
      {business.length > 0 ? (
        <section aria-labelledby="member-business" className="flex flex-col gap-2">
          <h3 id="member-business" className="m-0 text-callout font-semibold">
            {t('kyb.title')}
          </h3>
          <ComplianceTable columns={businessColumns} rows={businessRows} labels={labels} where="compliance/members:business" regionLabel={t('kyb.title')} stackBelow="sm" />
        </section>
      ) : null}
      {screening.length > 0 ? (
        <section aria-labelledby="member-screening" className="flex flex-col gap-2">
          <h3 id="member-screening" className="m-0 text-callout font-semibold">
            {t('todo.plural.sanctions')}
          </h3>
          <ComplianceTable columns={screeningColumns} rows={screeningRows} labels={labels} where="compliance/members:screening" regionLabel={t('todo.plural.sanctions')} stackBelow="sm" />
        </section>
      ) : null}
      {identity ? (
        <section aria-labelledby="member-identity" className="flex flex-col gap-2">
          <h3 id="member-identity" className="m-0 text-callout font-semibold">
            {t('members.checks.identity')}
          </h3>
          <KeyValueList
            items={[
              {
                label: t('records.col.when'),
                value: identity.checkedAt ? <Stamp iso={identity.checkedAt} mode="date" /> : '—',
                description: identity.duplicate ? t('kyb.person.duplicate') : undefined,
              },
            ]}
          />
        </section>
      ) : null}
    </div>
  )
}

async function payoutsPart(file: MemberFile) {
  const [t, labels] = await Promise.all([getTranslations('compliance'), complianceTableLabels()])
  if (file.payouts.length === 0) return <EmptyState sentence={t('payouts.empty')} />
  const state = (p: MemberFile['payouts'][number]): string =>
    p.pendingChange ? t('members.payouts.waitingInTodo') : p.active ? t('payouts.active') : t('payouts.inactive')
  const ending = (last: string | null): ReactNode =>
    last ? (
      <span translate="no" className="text-muted-foreground">
        {t('members.payouts.ending', { last })}
      </span>
    ) : null
  const columns: ComplianceColumn[] = [
    { id: 'holder', header: t('payouts.field.accountHolder'), width: '26ch', clip: true },
    { id: 'country', header: t('payouts.field.bankJurisdiction'), width: '10ch' },
    { id: 'added', header: t('payouts.field.addedAt'), width: '14ch' },
    { id: 'hold', header: t('payouts.field.holdUntil'), width: '14ch' },
    { id: 'state', header: t('payouts.field.state'), width: '24ch', clip: true },
  ]
  const rows: ComplianceRow[] = file.payouts.map((p) => ({
    key: p.accountId,
    cells: {
      holder: (
        <span className="flex flex-col">
          <span>{p.holder}</span>
          {ending(p.endingIn)}
        </span>
      ),
      country: p.bankCountry ? <span translate="no">{p.bankCountry}</span> : '—',
      added: <Stamp iso={p.addedAt} mode="date" />,
      hold: p.holdUntil ? <Stamp iso={p.holdUntil} mode="date" /> : '—',
      state: state(p),
    },
    mobile: {
      title: p.holder,
      meta: (
        <>
          {ending(p.endingIn)} · {state(p)}
        </>
      ),
    },
  }))
  return <ComplianceTable columns={columns} rows={rows} labels={labels} where="compliance/members:payouts" regionLabel={t('members.parts.payouts')} stackBelow="sm" />
}
