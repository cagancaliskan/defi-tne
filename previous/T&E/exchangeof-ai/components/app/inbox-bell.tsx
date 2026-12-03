/* <InboxBell> — the header's "what needs me" (plan v4.1 §1.4, 22 Sep 2026).

     <Shell aside={<InboxBell session={session} tenant={tenant} locale={locale} />}>

   Rendered by the four CUSTOMER frames in Shell's `aside` — RegisterFrame, MarketFrame,
   SettingsFrame and OnboardingFrame — and never by Shell itself: `authedShellData` runs for
   eight areas, and a desk, index or provider seat has no customer inbox. Renders nothing for a
   seat that is not a customer organisation's.

   STREAMED, NOT AWAITED. The inbox reads up to seven sources (lib/queries/inbox.ts). The bell
   sits in the header of every customer page, and a header that waits for seven reads is a
   page that waits for them. So the bell is its own Suspense boundary: the page paints, a
   quiet ghost of the same size holds the slot (no layout shift, `.shimmer`, no copy), and the
   button replaces it when the reads land.

   THE BUTTON'S NAME IS THE SENTENCE, THE DIGIT IS FOR THE EYE. `aria-label` is
   `common.inbox.waiting` filled with `count(n)` ("Inbox, 3 items need you") — a screen reader
   hears what the count means, not a bare number. The visible count is a `tabular-nums` span;
   never a <Figure>, because a <Figure> carries a Provenance BUTTON and a button inside a
   button is nested-interactive (plan §0.2 fact 6).

   EVERY ROW IS RENDERED HERE, ON THE SERVER, and handed to the client sheet as children:
   <EntityRef>, <StateChip>, <Stamp> and <Relative> stay server components, and no gloss
   function crosses the boundary.

   "WAITING FOR YOU" IS HOME'S LIST (W2 F2, BUILD-SPEC §3.2, AM-W2-4). The needs are Home's rows
   that are the reader's (lib/queries/work.ts, read once per request), drawn by the same
   renderer (components/app/work-rows.tsx) as the same divided <WorkItem> rows, every button
   outline, with no archive: a row leaves when the fact behind it does. The count is their
   number, which is Home's. "What changed" keeps its archive and move-back, in a fold. */
import { cookies } from 'next/headers'
import { getTranslations } from 'next-intl/server'
import { Suspense, type ReactNode } from 'react'

import { EntityRef } from '@/components/app/entity-ref'
import { InboxSheet, type InboxSheetLabels } from '@/components/app/inbox-sheet'
import type { InboxEntry } from '@/components/app/inbox'
import { Relative, type RelativeLabels } from '@/components/app/relative'
import { renderWorkRows } from '@/components/app/work-rows'
import { fill } from '@/components/figure/labels'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { listingTone, sliceTone } from '@/components/figure/state-groups'
import type { AlertAck } from '@/components/register/alert-inbox'
import { can } from '@/lib/auth/access'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import type { Viewer } from '@/lib/entity'
import { count } from '@/lib/fmt/fmt-v0'
import { entityViewerOf } from '@/lib/queries/auth/shell'
import { composeChanges, readSeen, SEEN_COOKIE, type ChangeItem } from '@/lib/queries/inbox'
import { loadWork } from '@/lib/queries/work'

type Tr = Awaited<ReturnType<typeof getTranslations>>

export async function InboxBell({ session, tenant, locale }: { session: AppSession | null; tenant: TenantContext | null; locale: string }) {
  if (!session || session.orgType !== 'customer' || !tenant) return null
  return (
    <Suspense fallback={<BellGhost />}>
      <BellBody session={session} tenant={tenant} locale={locale} />
    </Suspense>
  )
}

/** The slot while the reads are in flight: the button's footprint, no text, no number. */
function BellGhost() {
  return <span aria-hidden data-ghost="inbox" className="shimmer inline-block size-8 shrink-0 rounded-lg border" />
}

async function BellBody({ session, tenant, locale }: { session: AppSession; tenant: TenantContext; locale: string }) {
  const [t, c, m, st] = await Promise.all([getTranslations(), getTranslations('common'), getTranslations('market-common'), getTranslations('states')])
  const viewer = entityViewerOf(session)
  const jar = await cookies()
  const since = readSeen(jar.get(SEEN_COOKIE)?.value)
  const now = clock().iso()
  const relative = c.raw('relative') as RelativeLabels

  /* ONE LIST, TWO PLACES (W2 F2; R14). The bell reads what Home reads — `loadWork` is cached per
     request — and lists the rows that are the reader's: the same rows, the same words, the same
     buttons (all outline here; the sheet's primary is none of them), so the bell's count is
     Home's. What waits on someone else is Home's second group and not the bell's. */
  const work = await loadWork(session, tenant)
  const lang = locale === 'tr' ? 'tr' : 'en'
  const ack: AlertAck | null = can(session, 'register.alert.prefs')
    ? {
        locale: lang,
        label: t('register.alerts.gotIt'),
        pendingLabel: t('register.common.working'),
        banner: {
          messages: { ...(t.raw('register.results') as Record<string, string>), ...(t.raw('register.refusals') as Record<string, string>) },
          fallback: t('register.results.fallback'),
          refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
          invalid: { lede: t('register.form.invalid.lede'), jump: t('register.form.invalid.jump') },
        },
      }
    : null
  const needs: InboxEntry[] = renderWorkRows(
    work.rows.filter((r) => r.mine),
    { t, locale: lang, viewer, now, relative, surface: 'sheet', ack, org: work.setup.org || session.organizationName || '' },
  )
  const ctx: RowCtx = { c, m, st, viewer, now, relative }
  const changed: InboxEntry[] = composeChanges(work.sources, since).map((ch) => changeRow(ch, ctx))

  const labels: InboxSheetLabels = {
    title: c('inbox.title'),
    description: c('inbox.description'),
    close: c('sheet.close'),
    waitingNone: c('inbox.waitingNone'),
    waitingOne: c('inbox.waitingOne'),
    waiting: c.raw('inbox.waiting') as string,
    needs: c('inbox.needs'),
    changed: c('inbox.changed'),
    empty: c('inbox.empty'),
    changedEmpty: c('inbox.changedEmpty'),
    partial: c('inbox.partial'),
    archive: c.raw('inbox.archiveItem') as string,
    moveBack: c('inbox.moveBack'),
    moveBackItem: c.raw('inbox.moveBackItem') as string,
    archived: c('inbox.archived'),
  }

  return (
    <InboxSheet
      now={now}
      labels={labels}
      needs={needs}
      changes={changed}
      partial={work.partial}
      since={
        since ? (
          <>
            {c('inbox.since')} · <Stamp iso={since} />
          </>
        ) : (
          c('inbox.sinceFirst')
        )
      }
    />
  )
}

/* ── one row ─────────────────────────────────────────────────────────────────────────── */

type RowCtx = { c: Tr; m: Tr; st: Tr; viewer: Viewer; now: string; relative: RelativeLabels }

/** An instrument's gloss, or its code when the catalogue has no gloss for it. */
function instrumentName(m: Tr, code: string): string {
  return m.has(`instrument.${code}`) ? m(`instrument.${code}`) : code
}

function Row({ head, sentence, when, whenLabel, ctx }: { head: ReactNode; sentence: ReactNode; when: string | null; whenLabel?: string; ctx: RowCtx }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-body">{head}</div>
      <p className="m-0 text-footnote text-muted-foreground">
        {sentence}
        {when ? (
          <span className="whitespace-nowrap">
            {' · '}
            {around(whenLabel ?? '{when}', <Relative iso={when} now={ctx.now} labels={ctx.relative} />)}
          </span>
        ) : null}
      </p>
    </div>
  )
}

/** A `{when}` template around a rendered <Relative> — "uploaded 3 days ago" / "3 gün önce
 *  yüklendi": the language decides where the time sits, so the template does. */
function around(template: string, when: ReactNode): ReactNode {
  const [before, after = ''] = template.split('{when}')
  return (
    <>
      {before}
      {when}
      {after}
    </>
  )
}

function changeRow(ch: ChangeItem, ctx: RowCtx): InboxEntry {
  const { c, m, st, viewer } = ctx
  const lane = ch.entity === 'slice' ? 'slice' : 'listing'
  const name = ch.instrument ? instrumentName(m, ch.instrument) : c('thread.lane.listing')
  const gloss = st.has(`${lane}.${ch.state}`) ? st(`${lane}.${ch.state}`) : ch.state
  return {
    // The instant is part of the archive key: archiving "what changed" files THIS move, and the
    // next move of the same transfer comes back unarchived.
    key: `${ch.key}@${ch.at}`,
    kind: 'change',
    name,
    node: (
      <Row
        head={
          <>
            <EntityRef kind={ch.entity} id={ch.id} viewer={viewer}>{name}</EntityRef>
            <StateChip code={ch.state} gloss={gloss} tone={lane === 'slice' ? sliceTone(ch.state) : listingTone(ch.state)} />
            {ch.moves > 1 ? (
              <span className="rounded-md border px-1.5 text-caption tabular-nums text-muted-foreground">{fill(c.raw('inbox.repeats') as string, { count: count(ch.moves) })}</span>
            ) : null}
          </>
        }
        sentence={c(`inbox.moved.${lane}`)}
        when={ch.at}
        ctx={ctx}
      />
    ),
  }
}
