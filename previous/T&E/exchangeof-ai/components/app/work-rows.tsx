/* THE ONLY PLACE A WORK ROW'S WORDS RESOLVE (W2 F2; BUILD-SPEC §3.2, DECISIONS-SPEC §3.3 L2).

   `renderWorkRows(rows, ctx)` turns lib/queries/work.ts's rows into <WorkItem>s, for Home and
   for the bell alike, so the two can never word a row differently. Every button comes from the
   one row-action map (lib/queries/work-actions.ts, R3) or from the setup table; every href from
   lib/routes.ts; every number through lib/fmt.

   EMPHASIS (AM-W2-2 item 3, DESIGN-DIRECTION §0.9). On Home exactly one button is filled: the
   first row of mine whose action is real work. "Got it" is always ghost — dismissing is not the
   work. In the bell every button is outline (the sheet's one primary is none of them).

   VOCABULARY (D12, R30). A setup row carrying `audience` takes the one-person or personal
   wording; nothing here names a role. A row that waits on someone else says who can act
   ("Ruth Adeyemi can do this.", names through `listOf`) or that our compliance team reviews it.

   WAVE 3 (W3-L1, 26 Sep 2026; w3-register.md §4.8; B1-S N-5). A commitment whose terms are not all
   entered is a `terms` row for a seat that enters terms: its label, "{n} terms are not entered yet."
   and "Finish the terms", which opens the first term still pending (the row action map's). Finance's
   accounting-checks row opens the accounting view of Commitments (`leaseReviewAction`), where Review
   sits beside each draft — the one href the map gives, never one built here.

   Server module: it renders server components (<Relative>, <Stamp>) and hands the client
   islands (`ActionButton`) their Server Action by reference. */
import type { ReactNode } from 'react'
import type { getTranslations } from 'next-intl/server'
import {
  BadgeCheck,
  Banknote,
  BellRing,
  Building2,
  CreditCard,
  Database,
  FilePen,
  FileSearch,
  Handshake,
  Hourglass,
  Landmark,
  ListTodo,
  Lock,
  Plug,
  Receipt,
  ShieldCheck,
  Signature,
  Store,
  Tags,
  TriangleAlert,
  Unplug,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

import type { InboxEntry } from '@/components/app/inbox'
import { Relative, type RelativeLabels } from '@/components/app/relative'
import { WorkItem } from '@/components/app/work-item'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { ActionButton } from '@/components/register/action-button'
import { FOCUS, ICON, around, type AlertAck } from '@/components/register/alert-inbox'
import { isAlertType } from '@/components/register/alert-groups'
import { Button } from '@/components/ui/button'
import type { Locale } from '@/i18n/routing'
import { Link } from '@/i18n/navigation'
import { acknowledgeAlertAction } from '@/lib/actions/register/alerts'
import type { Viewer } from '@/lib/entity'
import { count } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { CapacityGotIt } from '@/components/market/follow-switch'
import { askCheckAction, capacityTarget, leaseReviewAction, workActionFor, type WorkAction } from '@/lib/queries/work-actions'
import type { SetupKey, WorkRow } from '@/lib/queries/work'
import { routes, withQuery } from '@/lib/routes'
import { documentKindLabel } from '@/lib/ui/labels'

type Tr = Awaited<ReturnType<typeof getTranslations>>

export type WorkRowsCtx = {
  /** Root-scoped translator (`getTranslations()`): every key below is a full path. */
  t: Tr
  locale: Locale
  viewer: Viewer
  /** `clock().iso()` — relative times come from the business clock (rule 4). */
  now: string
  relative: RelativeLabels
  /** `home` puts the page's one filled button on the first real work; `sheet` fills none. */
  surface: 'home' | 'sheet'
  /** What "Got it" needs; null for a seat without `register.alert.prefs` (then no button). */
  ack: AlertAck | null
  /** The organisation's name, for "Act for {org}". */
  org: string
}

/** A rendered row: the bell's entry shape plus whether it is the reader's to act on. */
export type WorkEntry = InboxEntry & { mine: boolean }

/** A row's head link on an alert group (R13): weight 500, no line, muted on hover. */
const HEAD_LINK = `plain font-medium text-foreground transition-colors hover:text-muted-foreground ${FOCUS}`

const INBOX_ICON: Record<string, LucideIcon> = {
  funding: Banknote,
  buyer_confirm: Handshake,
  quotes: Tags,
  document: Signature,
  quote_request: Tags,
  amber_hold: Hourglass,
  verify: BadgeCheck,
  terms: ListTodo,
  draft: FilePen,
  stale_sources: Unplug,
  capacity: BellRing,
}

const SETUP_ICON: Record<SetupKey, LucideIcon> = {
  company: Building2,
  people: Users,
  verification: ShieldCheck,
  data: Database,
  payout: Wallet,
  finality: Signature,
  provider_account: Plug,
  payment_method: CreditCard,
  mirror_ack: Signature,
  nda: Lock,
  agreements: Signature,
  invoice: Receipt,
}

/** The message segment of each setup key under `common.work.setup.*`. */
const SETUP_SEGMENT: Record<SetupKey, string> = {
  company: 'company',
  people: 'people',
  verification: 'verification',
  data: 'data',
  payout: 'payout',
  finality: 'finality',
  provider_account: 'providerAccount',
  payment_method: 'paymentMethod',
  mirror_ack: 'mirror',
  nda: 'nda',
  agreements: 'agreements',
  invoice: 'invoice',
}

/** A `{slot}` template around a rendered part; the language decides where the part sits. */
function slot(t: Tr, key: string, name: string, part: ReactNode): ReactNode {
  return around(t.raw(key) as string, name, part)
}

function instrumentName(t: Tr, code: string): string {
  return t.has(`market-common.instrument.${code}`) ? t(`market-common.instrument.${code}`) : code
}

export function renderWorkRows(rows: readonly WorkRow[], ctx: WorkRowsCtx): WorkEntry[] {
  const { t } = ctx
  let filled = ctx.surface !== 'home'

  /** The one button a row carries: a link, filled only for the first real work on Home. */
  const linkButton = (a: WorkAction | { label: string; href: string }): ReactNode => {
    const variant = filled ? 'outline' : 'default'
    filled = true
    const label = 'labelKey' in a ? t(a.labelKey) : a.label
    return (
      <Button asChild size="sm" variant={variant} className={FOCUS}>
        <Link href={a.href}>{label}</Link>
      </Button>
    )
  }

  /** Who else can act: "Ruth Adeyemi can do this." — or that nobody here can yet. */
  const whoCan = (holders: readonly string[]): string =>
    holders.length > 0 ? t('common.work.canDo', { names: listOf(holders, ctx.locale) }) : t('common.work.nobody')

  const out: WorkEntry[] = []
  for (const r of rows) {
    const entry = (name: string, icon: LucideIcon, title: ReactNode, sentence: ReactNode, action?: ReactNode, chip?: ReactNode): WorkEntry => ({
      key: r.key,
      kind: r.kind === 'inbox' ? r.item.kind : r.kind,
      name,
      mine: r.mine,
      node: <WorkItem key={r.key} kind={r.kind === 'inbox' ? r.item.kind : r.kind} rowKey={r.key} mine={r.mine} icon={icon} title={title} chip={chip} sentence={sentence} action={r.mine ? action : undefined} />,
    })

    switch (r.kind) {
      case 'inbox': {
        const item = r.item
        const icon = INBOX_ICON[item.kind] ?? TriangleAlert
        const act = r.mine ? workActionFor(item, ctx.viewer) : null
        const button = act ? linkButton(act) : undefined
        switch (item.kind) {
          case 'funding': {
            const name = instrumentName(t, item.instrument)
            out.push(entry(name, icon, name, t(item.requiresAction ? 'common.work.funding.actionSentence' : 'common.work.funding.sentence'), button))
            break
          }
          case 'buyer_confirm': {
            const name = instrumentName(t, item.instrument)
            out.push(entry(name, icon, name, slot(t, 'common.work.buyerConfirm.sentence', 'date', <Stamp iso={item.dueAt} />), button))
            break
          }
          case 'quotes': {
            const name = instrumentName(t, item.instrument)
            const sentence = item.quotes === 1 ? t('common.work.quotes.one') : t('common.work.quotes.many', { n: count(item.quotes) })
            out.push(entry(name, icon, name, sentence, button))
            break
          }
          case 'document': {
            // The row names the document by its KIND, in words. The stored title is a filename or an
            // id often enough (P10, P17, S25) that it is not a title a person reads; it stays one
            // hover away, in `title=`.
            const name = documentKindLabel(t, item.documentKind)
            const head = item.title && item.title !== name ? <span title={item.title}>{name}</span> : name
            out.push(entry(name, icon, head, t('common.work.document.sentence'), button))
            break
          }
          case 'quote_request': {
            const name = instrumentName(t, item.instrument)
            const when = item.at ? <Relative iso={item.at} now={ctx.now} labels={ctx.relative} /> : '—'
            out.push(entry(name, icon, name, slot(t, 'common.work.quoteRequest.sentence', 'when', when), button))
            break
          }
          case 'amber_hold': {
            const name = instrumentName(t, item.instrument)
            const sentence = item.distressSigned ? `${t('common.work.amber.waiting')} ${t('common.work.waitCompliance')}` : t('common.work.amber.sign')
            out.push(entry(name, icon, name, sentence, button))
            break
          }
          case 'verify':
            // Plan 3a (9 Oct 2026): a colleague's check is optional — it no longer stops a sale.
            out.push(entry(item.label, icon, item.label, t('register.commitment.notChecked'), button))
            break
          case 'terms': {
            // F5, narrowed to the sell terms (plan 3a): the row names what selling still needs.
            const sentence = item.pending === 1 && item.first ? t(`register.commitment.sellPending.${item.first}`) : t('register.commitment.sellPending.both')
            out.push(entry(item.label, icon, item.label, sentence, button))
            break
          }
          case 'draft':
            out.push(entry(item.label, icon, item.label, t('common.work.draft.sentence'), button))
            break
          case 'capacity': {
            // Round 3 · Stage 6 (0915): a followed instrument was offered or asked for. The title
            // opens the Market on it; "Got it" is its one button (ghost — dismissing is not the work).
            const name = instrumentName(t, item.instrument)
            const title = (
              <Link href={capacityTarget(item.instrument)} className={HEAD_LINK} data-capacity-open>
                {name}
              </Link>
            )
            const sentence = item.side === 'buy' ? t('common.work.capacity.offered') : t('common.work.capacity.asked')
            const gotIt = (
              <CapacityGotIt
                wantId={item.wantId}
                labels={{
                  label: t('common.work.capacity.gotIt'),
                  pending: t('common.work.capacity.gotItPending'),
                  refused: { impersonation_refused: t('market-common.follow.refused.impersonation_refused'), not_found: t('market-common.follow.refused.not_found') },
                  fallback: t('market-common.follow.failed'),
                }}
              />
            )
            out.push(entry(name, icon, title, sentence, gotIt))
            break
          }
          case 'stale_sources': {
            const name = t('common.work.sources.title')
            const sentence =
              item.stale === 1 ? t('common.work.sources.staleOne') : item.stale > 1 ? t('common.work.sources.staleMany', { n: count(item.stale) }) : t('common.work.sources.blocked')
            out.push(entry(name, icon, name, sentence, button))
            break
          }
        }
        break
      }

      case 'alerts': {
        const g = r.group
        const head = g.head.alertType
        const icon = isAlertType(head) ? ICON[head] : TriangleAlert
        const name = g.label ?? (t.has(`register.alerts.subject.${g.subject}`) ? t(`register.alerts.subject.${g.subject}`) : g.subject)
        const sentence = t.has(`register.alerts.say.${head}`) ? t(`register.alerts.say.${head}`) : head
        // R13: the subject is the row's link (it opens the record), and "Got it" is its one button.
        const title = (
          <Link href={g.target} className={HEAD_LINK} data-alert-open>
            {name}
          </Link>
        )
        const chip = g.urgent ? <StateChip code="critical" gloss={t('register.alerts.severity.critical')} tone="refused" /> : undefined
        const button = ctx.ack ? (
          <ActionButton
            action={acknowledgeAlertAction}
            locale={ctx.ack.locale}
            hidden={{ alertIds: g.ids.join(',') }}
            label={ctx.ack.label}
            pendingLabel={ctx.ack.pendingLabel}
            banner={ctx.ack.banner}
            variant="ghost"
            refreshOnOk
          />
        ) : undefined
        out.push(entry(name, icon, title, sentence, button, chip))
        break
      }

      case 'lease_review': {
        const name = t('common.work.leaseReview.title')
        const sentence = r.count === 1 ? t('common.work.leaseReview.one') : t('common.work.leaseReview.many', { n: count(r.count) })
        out.push(entry(name, Landmark, name, sentence, r.mine ? linkButton(leaseReviewAction()) : undefined))
        break
      }

      case 'sell': {
        // R15: words, no dollar figure — a figure is a popover button, a second control.
        // Walk loop 2 (Z8): a commitment with its terms in and nothing on offer says so, and the
        // button is the record's own — "Put it on offer".
        const sentence = r.fresh ? t('common.work.sell.fresh', { days: count(r.daysRemaining) }) : t('common.work.sell.sentence', { days: count(r.daysRemaining) })
        const href = withQuery(routes.market.transferNew, { commitment: r.commitmentId })
        out.push(entry(r.label, Store, r.label, sentence, linkButton({ label: t(r.fresh ? 'register.commitment.action.sell' : 'common.work.action.sell'), href })))
        break
      }

      case 'terms_check': {
        const sentence =
          r.state === 'ask'
            ? t('common.work.termsCheck.askSell')
            : r.state === 'waiting'
              ? t('common.work.termsCheck.waiting')
              : t(`common.work.termsCheck.returned.${r.reason ?? 'other'}`)
        out.push(entry(r.label, FileSearch, r.label, sentence, r.mine ? linkButton(askCheckAction(r.commitmentId)) : undefined))
        break
      }

      case 'setup': {
        const { title, sentence, action } = setupWords(r, ctx)
        const tail = r.mine ? null : r.waitingOn === 'compliance' ? null : whoCan(r.holders)
        const said = r.waitingOn === 'compliance' ? t('common.work.waitCompliance') : tail ? `${sentence} ${tail}` : sentence
        out.push(entry(title, SETUP_ICON[r.setup], title, said, r.mine && r.href ? linkButton({ label: action, href: r.href }) : undefined))
        break
      }

      case 'setup_more':
        out.push({
          key: r.key,
          kind: r.kind,
          name: '',
          mine: false,
          node: (
            <p key={r.key} role="listitem" data-work-row="setup_more" className="m-0 border-b border-border px-3 py-2.5 text-footnote text-muted-foreground last:border-b-0">
              {r.count === 1 ? t('common.work.setup.moreOne') : t('common.work.setup.moreMany', { n: count(r.count) })}
            </p>
          ),
        })
        break
    }
  }
  return out
}

/** A setup row's title, sentence and button label (the BUILD-SPEC §3.2 table, with the
 *  DECISIONS-SPEC §3.3 one-person and personal wordings). */
function setupWords(r: Extract<WorkRow, { kind: 'setup' }>, ctx: WorkRowsCtx): { title: string; sentence: string; action: string } {
  const { t } = ctx
  const seg = SETUP_SEGMENT[r.setup]
  const k = (leaf: string) => `common.work.setup.${seg}.${leaf}`
  const personal = r.audience === 'personal'
  const solo = r.audience === 'solo' || personal
  const readAndSign = t('common.work.action.readAndSign')

  switch (r.setup) {
    case 'company':
      return personal
        ? { title: t(k('personalTitle')), sentence: t(k('personalSentence')), action: t(k('action')) }
        : { title: t(k('title')), sentence: t(k('sentence')), action: t(k('action')) }
    case 'people':
      return solo
        ? { title: t(k('soloTitle'), { org: ctx.org }), sentence: t(k('soloSentence')), action: t(k('soloAction')) }
        : { title: t(k('title')), sentence: t(k('sentence')), action: t(k('action')) }
    case 'verification': {
      const v = r.variant ?? 'either'
      if (personal) {
        const leaf = v === 'charts' ? 'personalCharts' : v === 'sell' ? 'personalSell' : v === 'buy' ? 'personalBuy' : 'personalEither'
        return { title: t(k('personalTitle')), sentence: t(k(leaf)), action: t(k('personalAction')) }
      }
      const leaf = v === 'sell' ? 'sell' : v === 'buy' ? 'buy' : 'either'
      return { title: t(k('title')), sentence: t(k(leaf)), action: t(k('action')) }
    }
    case 'data':
      return r.variant === 'commitment'
        ? { title: t(k('title')), sentence: t(k('commitment')), action: t(k('actionCommitment')) }
        : { title: t(k('title')), sentence: t(k('connect')), action: t(k('actionConnect')) }
    case 'payout':
      return { title: t(k('title')), sentence: personal ? t(k('personalSentence')) : t(k('sentence')), action: t(k('action')) }
    case 'finality':
      // The legal text's own name (R27: legal keys are read where they are).
      return { title: t('onboarding.acknowledgements.kinds.finality.name'), sentence: t(k('sentence')), action: readAndSign }
    case 'provider_account':
      return { title: t(k('title')), sentence: t(k('sentence')), action: t(k('action')) }
    case 'payment_method':
      return { title: t(k('title')), sentence: t(k('sentence')), action: t(k('action')) }
    case 'mirror_ack':
      return { title: t('onboarding.acknowledgements.kinds.mirror_intermediation_ban.name'), sentence: t(k('sentence')), action: readAndSign }
    case 'nda':
      return { title: t('market-common.nav.nda'), sentence: t(k('sentence')), action: readAndSign }
    case 'invoice':
      return { title: t(k('title')), sentence: personal ? t(k('personalSentence')) : t(k('sentence')), action: t(k('action')) }
    case 'agreements': {
      const n = r.count ?? 1
      return { title: t(k('title')), sentence: n === 1 ? t(k('one')) : t(k('many'), { n: count(n) }), action: readAndSign }
    }
  }
}

/** The Home count heading's words: "Nothing needs you." / "One thing needs you." / "{n} things
 *  need you." (register.home.needs*). */
export function needsSentence(t: Tr, n: number): string {
  return n === 0 ? t('register.home.needsNone') : n === 1 ? t('register.home.needsOne') : t('register.home.needsMany', { n: count(n) })
}
